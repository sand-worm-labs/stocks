// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {Test, Vm} from "forge-std/Test.sol";

import {ISlipstreamRouter} from "../../src/interfaces/ISlipstreamRouter.sol";
import {PoolPricing} from "../../src/pricing/PoolPricing.sol";
import {Stock} from "../../src/registry/StockTypes.sol";
import {AmmMath} from "../../src/testnet/market/AmmMath.sol";
import {StockPool} from "../../src/testnet/market/StockPool.sol";
import {StockPoolFactory} from "../../src/testnet/market/StockPoolFactory.sol";
import {StockRouter} from "../../src/testnet/market/StockRouter.sol";
import {TestUSDC} from "../../src/testnet/market/TestUSDC.sol";

/// @dev AmmMath is an internal library, so it is called through this
contract MathProbe {
    function tickAt(uint160 root) external pure returns (int24) {
        return AmmMath.tickAt(root);
    }

    function sqrtPrice(uint256 reserve0, uint256 reserve1) external pure returns (uint160) {
        return AmmMath.sqrtPriceX96(reserve0, reserve1);
    }
}

/// @dev PoolPricing is an internal library, so it is called through this
contract PricingProbe {
    function trusted(Stock memory stock) external view returns (uint160) {
        return PoolPricing.trustedPrice(stock);
    }
}

/// @dev A token that, while it moves, calls something else: what a token with hooks can do to whatever calls it
contract CallingBackToken {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    address public hookTarget;
    bytes public hookData;
    bool public wasBlocked;
    bool public gotThrough;

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function arm(address target, bytes calldata data) external {
        hookTarget = target;
        hookData = data;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        _move(msg.sender, to, amount);
        _callBack();
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        allowance[from][msg.sender] -= amount;
        _move(from, to, amount);
        _callBack();
        return true;
    }

    function _move(address from, address to, uint256 amount) private {
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
    }

    // Once: the call is made as the token, and what came of it is kept
    function _callBack() private {
        address target = hookTarget;
        if (target == address(0)) return;
        hookTarget = address(0);
        (bool ok,) = target.call(hookData);
        if (ok) gotThrough = true;
        else wasBlocked = true;
    }
}

/// @dev A token that answers a transfer with nothing at all, as USDT does
contract NoAnswerToken {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }

    function transfer(address to, uint256 amount) external {
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
    }

    function transferFrom(address from, address to, uint256 amount) external {
        allowance[from][msg.sender] -= amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
    }
}

contract StockPoolTest is Test {
    uint256 private constant Q96 = 1 << 96;
    uint16 private constant FEE_BPS = 5;
    int24 private constant TICK_SPACING = 10;

    // Two tokens that mint freely stand for USDC and a stock: the pool does not care which is which
    TestUSDC private tokenA;
    TestUSDC private tokenB;
    StockPoolFactory private factory;
    StockRouter private router;
    StockPool private pool;
    MathProbe private mathProbe;
    address private trader = makeAddr("trader");

    function setUp() public {
        tokenA = new TestUSDC();
        tokenB = new TestUSDC();
        factory = new StockPoolFactory();
        router = new StockRouter(factory);
        factory.setRouter(address(router));
        mathProbe = new MathProbe();
        pool = StockPool(factory.createPool(address(tokenA), address(tokenB), TICK_SPACING, FEE_BPS));
    }

    // A pool of 1,000,000 of token0 and 10,000 of token1: token1 is worth 0.01 of token0 per unit... in raw terms, a price of 0.01
    function _fund(uint256 amount0, uint256 amount1) private {
        TestUSDC t0 = TestUSDC(pool.token0());
        TestUSDC t1 = TestUSDC(pool.token1());
        t0.mint(address(pool), amount0);
        t1.mint(address(pool), amount1);
        pool.sync();
    }

    function _swap(address tokenIn, address tokenOut, uint256 amountIn, uint160 limit) private returns (uint256) {
        TestUSDC(tokenIn).mint(trader, amountIn);
        vm.startPrank(trader);
        TestUSDC(tokenIn).approve(address(router), amountIn);
        uint256 out = router.exactInputSingle(
            ISlipstreamRouter.ExactInputSingleParams(tokenIn, tokenOut, TICK_SPACING, trader, 0, amountIn, 0, limit)
        );
        vm.stopPrank();
        return out;
    }

    // ------------------------------------------------------------------------------------------------------------------------ price and tick
    function test_theTokensAreInAddressOrder_andFoundInEitherOrder() public view {
        assertLt(uint256(uint160(pool.token0())), uint256(uint160(pool.token1())));
        assertEq(factory.getPool(address(tokenA), address(tokenB), TICK_SPACING), address(pool));
        assertEq(factory.getPool(address(tokenB), address(tokenA), TICK_SPACING), address(pool));
    }

    function test_thePriceIsWhatTheReservesSay() public {
        _fund(1_000_000e6, 10_000e6);
        (uint160 root, int24 tick,,,,) = pool.slot0();
        // 10,000 of token1 for 1,000,000 of token0: a price of 0.01, whose square root is 0.1
        assertApproxEqRel(uint256(root), Q96 / 10, 1e-9 ether);
        assertApproxEqAbs(tick, -46_055, 1);
    }

    function test_theDepthIsTheSquareRootOfTheProduct() public {
        _fund(1_000_000e6, 10_000e6);
        assertEq(pool.liquidity(), 100_000e6);
    }

    function test_aPoolWithNothingInItHasNoPrice() public {
        vm.expectRevert(AmmMath.NoReserves.selector);
        mathProbe.sqrtPrice(0, 1);
        vm.expectRevert(AmmMath.NoReserves.selector);
        pool.slot0();
    }

    function test_tickMatchesTheLogarithmWithinOne() public view {
        // Prices and their ticks, worked out outside the chain: floor(ln(price) / ln(1.0001))
        assertApproxEqAbs(mathProbe.tickAt(mathProbe.sqrtPrice(1, 1)), 0, 1);
        assertApproxEqAbs(mathProbe.tickAt(mathProbe.sqrtPrice(1, 100)), 46_054, 1);
        assertApproxEqAbs(mathProbe.tickAt(mathProbe.sqrtPrice(100, 1)), -46_055, 1);
        assertApproxEqAbs(mathProbe.tickAt(mathProbe.sqrtPrice(1, 1_000_000)), 138_162, 1);
        assertApproxEqAbs(mathProbe.tickAt(mathProbe.sqrtPrice(1_000_000, 1)), -138_163, 1);
        assertApproxEqAbs(mathProbe.tickAt(mathProbe.sqrtPrice(10_000, 162)), -41_230, 1);
    }

    function testFuzz_aHigherPriceNeverHasALowerTick(uint96 a, uint96 b) public view {
        vm.assume(a > 1e6 && b > 1e6);
        uint160 low = mathProbe.sqrtPrice(1e12, uint256(a));
        uint160 high = mathProbe.sqrtPrice(1e12, uint256(b));
        if (low <= high) assertLe(mathProbe.tickAt(low), mathProbe.tickAt(high));
        else assertGe(mathProbe.tickAt(low), mathProbe.tickAt(high));
    }

    // ------------------------------------------------------------------------------------------------------------------------ trades move the price
    function test_buyingTheStockRaisesItsPrice_andSellingLowersIt() public {
        _fund(1_000_000e6, 1_000_000e6);
        (uint160 before,,,,,) = pool.slot0();

        // Putting token0 in takes token1 out: token1 gets scarcer, so token0 is worth less per token1 and the price (token1 per token0) falls
        _swap(pool.token0(), pool.token1(), 50_000e6, 0);
        (uint160 afterSell,,,,,) = pool.slot0();
        assertLt(afterSell, before);

        _swap(pool.token1(), pool.token0(), 100_000e6, 0);
        (uint160 afterBuy,,,,,) = pool.slot0();
        assertGt(afterBuy, afterSell);
    }

    function test_aTradePaysWhatTheConstantProductSays_andTheFeeStaysInThePool() public {
        _fund(1_000_000e6, 1_000_000e6);
        uint256 kBefore = 1_000_000e6 * uint256(1_000_000e6);

        uint256 amountIn = 10_000e6;
        uint256 out = _swap(pool.token0(), pool.token1(), amountIn, 0);

        uint256 afterFee = (amountIn * (10_000 - FEE_BPS)) / 10_000;
        assertEq(out, (1_000_000e6 * afterFee) / (1_000_000e6 + afterFee));
        (uint256 reserve0, uint256 reserve1) = pool.reserves();
        assertEq(reserve0, 1_000_000e6 + amountIn);
        assertEq(reserve1, 1_000_000e6 - out);
        assertGt(reserve0 * reserve1, kBefore);
        assertEq(TestUSDC(pool.token1()).balanceOf(trader), out);
    }

    function test_aDeeperPoolMovesLessForTheSameTrade() public {
        _fund(1_000_000e6, 1_000_000e6);
        StockPool deep = StockPool(factory.createPool(address(tokenA), address(tokenB), 60, FEE_BPS));
        TestUSDC(deep.token0()).mint(address(deep), 100_000_000e6);
        TestUSDC(deep.token1()).mint(address(deep), 100_000_000e6);

        (uint160 shallowBefore,,,,,) = pool.slot0();
        (uint160 deepBefore,,,,,) = deep.slot0();
        _swap(pool.token0(), pool.token1(), 100_000e6, 0);
        TestUSDC(deep.token0()).mint(trader, 100_000e6);
        vm.startPrank(trader);
        TestUSDC(deep.token0()).approve(address(router), 100_000e6);
        router.exactInputSingle(
            ISlipstreamRouter.ExactInputSingleParams(deep.token0(), deep.token1(), 60, trader, 0, 100_000e6, 0, 0)
        );
        vm.stopPrank();
        (uint160 shallowAfter,,,,,) = pool.slot0();
        (uint160 deepAfter,,,,,) = deep.slot0();

        assertGt(shallowBefore - shallowAfter, deepBefore - deepAfter);
    }

    function test_aTradeThatWouldPassItsPriceLimitFails() public {
        _fund(1_000_000e6, 1_000_000e6);
        (uint160 root,,,,,) = pool.slot0();
        address token0 = pool.token0();
        address token1 = pool.token1();
        // Selling token0 pushes the price down; a limit just under the price is passed by any real trade
        TestUSDC(token0).mint(trader, 100_000e6);
        vm.startPrank(trader);
        TestUSDC(token0).approve(address(router), 100_000e6);
        vm.expectRevert(StockRouter.PriceLimit.selector);
        router.exactInputSingle(
            ISlipstreamRouter.ExactInputSingleParams(
                token0, token1, TICK_SPACING, trader, 0, 100_000e6, 0, root - uint160(Q96 / 1000)
            )
        );
        vm.stopPrank();
    }

    function test_aTradeThatPaysTooLittleFails() public {
        _fund(1_000_000e6, 1_000_000e6);
        address token0 = pool.token0();
        address token1 = pool.token1();
        TestUSDC(token0).mint(trader, 1000e6);
        vm.startPrank(trader);
        TestUSDC(token0).approve(address(router), 1000e6);
        vm.expectPartialRevert(StockRouter.TooLittleReceived.selector);
        router.exactInputSingle(
            ISlipstreamRouter.ExactInputSingleParams(token0, token1, TICK_SPACING, trader, 0, 1000e6, 1000e6, 0)
        );
        vm.stopPrank();
    }

    function test_aPairWithNoPoolIsRefused() public {
        vm.expectRevert(StockRouter.NoPool.selector);
        router.exactInputSingle(
            ISlipstreamRouter.ExactInputSingleParams(address(tokenA), address(tokenB), 200, trader, 0, 1, 0, 0)
        );
    }

    function test_aTradeSaysItHappened() public {
        _fund(1_000_000e6, 1_000_000e6);
        vm.recordLogs();
        uint256 out = _swap(pool.token0(), pool.token1(), 1000e6, 0);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        Vm.Log memory swapLog = logs[logs.length - 1];
        assertEq(swapLog.emitter, address(pool));
        (int256 amount0, int256 amount1,,,) = abi.decode(swapLog.data, (int256, int256, uint160, uint128, int24));
        assertEq(amount0, int256(1000e6));
        assertEq(amount1, -int256(out));
    }

    // ------------------------------------------------------------------------------------------------------------------------ who can do what
    function test_onlyTheRouterTakesTokensOut() public {
        _fund(1_000_000e6, 1_000_000e6);
        address token0 = pool.token0();
        vm.expectRevert(StockPool.RouterOnly.selector);
        pool.pay(token0, trader, 1, trader, 1);
    }

    function test_onlyTheOwnerMakesPools_andOnlyOnePerSpacing() public {
        vm.prank(trader);
        vm.expectRevert(StockPoolFactory.OwnerOnly.selector);
        factory.createPool(address(tokenA), address(tokenB), 200, FEE_BPS);

        vm.expectRevert(abi.encodeWithSelector(StockPoolFactory.PoolExists.selector, address(pool)));
        factory.createPool(address(tokenB), address(tokenA), TICK_SPACING, FEE_BPS);

        vm.expectRevert(StockPoolFactory.SameToken.selector);
        factory.createPool(address(tokenA), address(tokenA), 200, FEE_BPS);
    }

    // ------------------------------------------------------------------------------------------------------------------------ the oracle
    function test_theAverageTickOverAQuietWindowIsTheTick() public {
        _fund(1_000_000e6, 1_000_000e6);
        (, int24 tick,,,,) = pool.slot0();
        skip(600);

        uint32[] memory ago = new uint32[](2);
        ago[0] = 300;
        ago[1] = 0;
        (int56[] memory cumulatives,) = pool.observe(ago);
        assertEq(int256(cumulatives[1] - cumulatives[0]) / 300, int256(tick));
    }

    function test_aTradeMovesTheAverageOnlyFromWhenItHappened() public {
        _fund(1_000_000e6, 1_000_000e6);
        (, int24 tickBefore,,,,) = pool.slot0();
        skip(600);

        _swap(pool.token1(), pool.token0(), 300_000e6, 0);
        (, int24 tickAfter,,,,) = pool.slot0();
        assertGt(tickAfter, tickBefore);
        skip(300);

        // Over the last 600 seconds the tick was the old one for 300 and the new one for 300
        uint32[] memory ago = new uint32[](2);
        ago[0] = 600;
        ago[1] = 0;
        (int56[] memory cumulatives,) = pool.observe(ago);
        int256 average = int256(cumulatives[1] - cumulatives[0]) / 600;
        assertGt(average, int256(tickBefore));
        assertLt(average, int256(tickAfter));
    }

    // ------------------------------------------------------------------------------------------------------------------------ the vault reads it
    function _listed() private view returns (Stock memory) {
        // tokenB stands for the stock and tokenA for USDC
        return
            Stock(address(tokenB), address(pool), address(router), TICK_SPACING, pool.token0() == address(tokenA), true);
    }

    function test_theVaultsOwnPriceCheckTrustsAPoolThatHasSettled() public {
        _fund(1_000_000e6, 1_000_000e6);
        skip(3600);
        (uint160 root,,,,,) = pool.slot0();
        assertEq(new PricingProbe().trusted(_listed()), root);
    }

    // The mirror could not do this: its average was its price, so a sudden move never looked sudden. A pool with a price of its own does.
    function test_theVaultsPriceCheckRefusesAPoolThatJustMovedFar() public {
        _fund(1_000_000e6, 1_000_000e6);
        skip(3600);
        _swap(pool.token1(), pool.token0(), 600_000e6, 0);

        PricingProbe probe = new PricingProbe();
        Stock memory listed = _listed();
        vm.expectRevert(abi.encodeWithSelector(PoolPricing.PriceOutOfLine.selector, address(tokenB)));
        probe.trusted(listed);
    }

    function test_theVaultsPriceCheckTrustsItAgainOnceTheMoveHasHeldForTheWindow() public {
        _fund(1_000_000e6, 1_000_000e6);
        skip(3600);
        _swap(pool.token1(), pool.token0(), 600_000e6, 0);
        skip(3600);

        (uint160 root,,,,,) = pool.slot0();
        assertEq(new PricingProbe().trusted(_listed()), root);
    }

    // ------------------------------------------------------------------------------------------------------------------------ tokens that misbehave
    function test_aTokenThatCallsBackCannotStartAnotherTradeInTheMiddleOfOne() public {
        CallingBackToken odd = new CallingBackToken();
        StockPool oddPool = StockPool(factory.createPool(address(odd), address(tokenA), 200, FEE_BPS));
        odd.mint(address(oddPool), 1_000_000e6);
        tokenA.mint(address(oddPool), 1_000_000e6);
        oddPool.sync();

        // As the trader's odd tokens are paid in, the token starts a second trade in the same router. It has the funds and the approval to make it, so
        // only the router's guard stands in the way.
        odd.mint(trader, 1000e6);
        tokenA.mint(address(odd), 10e6);
        vm.prank(address(odd));
        tokenA.approve(address(router), type(uint256).max);
        bytes memory again = abi.encodeCall(
            router.exactInputSingle,
            (ISlipstreamRouter.ExactInputSingleParams(address(tokenA), address(odd), 200, trader, 0, 1e6, 0, 0))
        );
        odd.arm(address(router), again);

        vm.startPrank(trader);
        odd.approve(address(router), 1000e6);
        router.exactInputSingle(
            ISlipstreamRouter.ExactInputSingleParams(address(odd), address(tokenA), 200, trader, 0, 1000e6, 0, 0)
        );
        vm.stopPrank();

        assertTrue(odd.wasBlocked());
        assertFalse(odd.gotThrough());
        assertGt(tokenA.balanceOf(trader), 0);
    }

    function test_aTokenThatCallsBackAsItIsPaidOutCannotTouchThePoolsOracle() public {
        CallingBackToken odd = new CallingBackToken();
        StockPool oddPool = StockPool(factory.createPool(address(odd), address(tokenA), 200, FEE_BPS));
        odd.mint(address(oddPool), 1_000_000e6);
        tokenA.mint(address(oddPool), 1_000_000e6);
        oddPool.sync();

        // As the pool pays the odd token out, the token tries to write the oracle before the trade has
        odd.arm(address(oddPool), abi.encodeCall(oddPool.sync, ()));
        _swapInto(oddPool, address(tokenA), address(odd), 1000e6);

        assertTrue(odd.wasBlocked());
        assertFalse(odd.gotThrough());
    }

    function test_aTokenThatCallsBackAsItIsPaidInCannotTouchThePoolsOracle() public {
        CallingBackToken odd = new CallingBackToken();
        StockPool oddPool = StockPool(factory.createPool(address(odd), address(tokenA), 200, FEE_BPS));
        odd.mint(address(oddPool), 1_000_000e6);
        tokenA.mint(address(oddPool), 1_000_000e6);
        oddPool.sync();

        // The trader's odd tokens are already in the pool when the token calls back, and what the trader is to get is not yet out: the pool's
        // reserves are in the middle of a trade, so a tick written now would be a price no one could have traded at
        odd.mint(trader, 1000e6);
        odd.arm(address(oddPool), abi.encodeCall(oddPool.sync, ()));
        vm.startPrank(trader);
        odd.approve(address(router), 1000e6);
        router.exactInputSingle(
            ISlipstreamRouter.ExactInputSingleParams(address(odd), address(tokenA), 200, trader, 0, 1000e6, 0, 0)
        );
        vm.stopPrank();

        assertTrue(odd.wasBlocked());
        assertFalse(odd.gotThrough());
        assertGt(tokenA.balanceOf(trader), 0);
    }

    function test_aTokenThatCallsBackAsItIsPaidInCannotReadAPriceFromTheMiddleOfATrade() public {
        CallingBackToken odd = new CallingBackToken();
        StockPool oddPool = StockPool(factory.createPool(address(odd), address(tokenA), 200, FEE_BPS));
        odd.mint(address(oddPool), 1_000_000e6);
        tokenA.mint(address(oddPool), 1_000_000e6);
        oddPool.sync();

        // A vault or a rule module that read the pool from here would read a price that is half a trade
        odd.mint(trader, 1000e6);
        odd.arm(address(oddPool), abi.encodeCall(oddPool.slot0, ()));
        vm.startPrank(trader);
        odd.approve(address(router), 1000e6);
        router.exactInputSingle(
            ISlipstreamRouter.ExactInputSingleParams(address(odd), address(tokenA), 200, trader, 0, 1000e6, 0, 0)
        );
        vm.stopPrank();

        assertTrue(odd.wasBlocked());
        assertFalse(odd.gotThrough());
        // And once the trade is over the price can be read as it always could
        (uint160 root,,,,,) = oddPool.slot0();
        assertGt(root, 0);
    }

    function test_theRouterAloneOpensATrade() public {
        vm.expectRevert(StockPool.RouterOnly.selector);
        pool.open();
        vm.prank(address(router));
        pool.open();
        // Opened, a trade cannot be opened again before it has been paid
        vm.prank(address(router));
        vm.expectRevert(StockPool.Reentered.selector);
        pool.open();
    }

    function test_aTokenThatAnswersATransferWithNothingStillTrades() public {
        NoAnswerToken quiet = new NoAnswerToken();
        StockPool quietPool = StockPool(factory.createPool(address(quiet), address(tokenA), 200, FEE_BPS));
        quiet.mint(address(quietPool), 1_000_000e6);
        tokenA.mint(address(quietPool), 1_000_000e6);
        quietPool.sync();

        // In: the router takes the quiet token from the trader; out: the pool pays it back out
        quiet.mint(trader, 1000e6);
        vm.startPrank(trader);
        quiet.approve(address(router), 1000e6);
        uint256 got = router.exactInputSingle(
            ISlipstreamRouter.ExactInputSingleParams(address(quiet), address(tokenA), 200, trader, 0, 1000e6, 0, 0)
        );
        vm.stopPrank();
        assertGt(got, 0);

        uint256 back = _swapInto(quietPool, address(tokenA), address(quiet), 1000e6);
        assertEq(quiet.balanceOf(trader), back);
    }

    // A trade of `amountIn` of `tokenIn` for `tokenOut` in another pool, by the trader; answers what came out
    function _swapInto(StockPool other, address tokenIn, address tokenOut, uint256 amountIn) private returns (uint256) {
        TestUSDC(tokenIn).mint(trader, amountIn);
        vm.startPrank(trader);
        TestUSDC(tokenIn).approve(address(router), amountIn);
        uint256 out = router.exactInputSingle(
            ISlipstreamRouter.ExactInputSingleParams(tokenIn, tokenOut, other.tickSpacing(), trader, 0, amountIn, 0, 0)
        );
        vm.stopPrank();
        return out;
    }
}
