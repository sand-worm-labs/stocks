// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {Test, console} from "forge-std/Test.sol";

import {MockCLPool} from "./mocks/MockCLPool.sol";
import {MockCLRouter} from "./mocks/MockCLRouter.sol";
import {MockReadings} from "./mocks/MockReadings.sol";
import {MockToken} from "./mocks/MockToken.sol";

import {Allocation} from "../src/blocks/types/Allocation.sol";
import {BasketWeighting, Indicator, Op} from "../src/blocks/types/Enums.sol";
import {Channels} from "../src/blocks/Channels.sol";
import {NoStock, NotABasket} from "../src/blocks/BlockErrors.sol";
import {BasketBlock} from "../src/blocks/leaves/BasketBlock.sol";
import {CashBlock} from "../src/blocks/leaves/CashBlock.sol";
import {Basket} from "../src/basket/Basket.sol";
import {BasketShares} from "../src/basket/BasketShares.sol";
import {ComparisonCondition} from "../src/blocks/conditions/ComparisonCondition.sol";
import {IfBlock} from "../src/blocks/logic/IfBlock.sol";
import {BasketDeposits} from "../src/basket/BasketDeposits.sol";
import {BasketFactory} from "../src/basket/BasketFactory.sol";
import {BasketSettings} from "../src/basket/BasketTypes.sol";
import {PoolPricing} from "../src/pricing/PoolPricing.sol";
import {StockRegistry} from "../src/registry/StockRegistry.sol";
import {StockSetup} from "../src/registry/StockTypes.sol";

/// @dev Prices: USDC (6 decimals) is token0 and a stock (8 decimals) token1, so $100 is one raw stock for one raw USDC, with a sqrtPrice of 2^96
/// and a tick of 0. $200 is half the stock for a USDC. The mock router takes 0.3% on every swap, so a stock bought for $300 is worth $299.10.
/// A pool is made with the same amount of USDC and of stock at $100, so the USDC on one side is half its depth.
abstract contract BasketFixture is Test {
    uint160 internal constant ROOT_100 = uint160(1 << 96);
    uint160 internal constant ROOT_200 = 56022770974786139918731938227;
    int24 internal constant TICK_200 = -6932;
    uint256 internal constant DEEP = 500_000e6;

    address internal poolFactory = makeAddr("pool factory");
    address internal curator = makeAddr("curator");
    address internal keeper = makeAddr("keeper");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal stranger = makeAddr("stranger");

    MockToken internal usdc;
    MockCLRouter internal router;
    StockRegistry internal registry;
    MockReadings internal readings;
    BasketFactory internal factory;

    MockToken[] internal tokens;
    MockCLPool[] internal pools;

    function setUp() public virtual {
        vm.warp(1_800_000_000);
        usdc = new MockToken(6);
        router = new MockCLRouter(poolFactory);
        registry = new StockRegistry(address(usdc), address(this));
        readings = new MockReadings();
        factory = new BasketFactory(registry);

        usdc.mint(alice, 10_000e6);
        usdc.mint(bob, 10_000e6);
    }

    /// A stock at $100 in a pool with `side` of USDC and as much stock, so a depth of twice that
    function _addStock(uint256 side) internal returns (uint256 position) {
        MockToken token = new MockToken(8);
        MockCLPool pool = new MockCLPool(address(usdc), address(token), poolFactory);
        router.setPool(address(usdc), address(token), pool);
        pool.setPrice(ROOT_100, 0);
        usdc.mint(address(pool), side);
        token.mint(address(pool), side);
        registry.list(StockSetup(address(token), address(pool), address(router), 10));
        tokens.push(token);
        pools.push(pool);
        return tokens.length - 1;
    }

    function _stocks(uint256 from, uint256 to) internal view returns (address[] memory list) {
        list = new address[](to - from);
        for (uint256 i = from; i < to; i++) {
            list[i - from] = address(tokens[i]);
        }
    }

    function _settings(BasketWeighting weighting, uint16 cashBps, uint256 minPoolDepth)
        internal
        view
        returns (BasketSettings memory)
    {
        return BasketSettings({
            name: "Sandworm Basket",
            symbol: "SWF",
            curator: address(0),
            keeper: keeper,
            weighting: weighting,
            topN: 0,
            readings: readings,
            cashBps: cashBps,
            maxSlippageBps: 100,
            minPoolDepth: minPoolDepth,
            driftBps: 500,
            roundInterval: 1 days,
            isPrivate: false
        });
    }

    function _make(BasketSettings memory settings, address[] memory list) internal returns (Basket basket) {
        return _makeWith(settings, list, new uint256[](0));
    }

    function _makeWith(BasketSettings memory settings, address[] memory list, uint256[] memory weights)
        internal
        returns (Basket basket)
    {
        vm.prank(curator);
        basket = factory.create(settings, list, weights, bytes32(0));
        vm.prank(alice);
        usdc.approve(address(basket), type(uint256).max);
        vm.prank(bob);
        usdc.approve(address(basket), type(uint256).max);
    }

    function _deposit(Basket basket, address person, uint256 amount) internal {
        vm.prank(person);
        basket.requestDeposit(amount);
    }

    /// A whole round, in pages of `page` stocks
    function _round(Basket basket, uint256 page) internal {
        vm.warp(block.timestamp + 1 days);
        vm.prank(keeper);
        basket.startRound();
        while (basket.phase() != Basket.Phase.Idle) {
            vm.prank(keeper);
            basket.step(page);
        }
    }

    function _claim(Basket basket, address person, uint256 epoch) internal returns (uint256) {
        vm.prank(person);
        basket.claim(epoch);
        return basket.balanceOf(person);
    }

    function _held(Basket basket, uint256 position) internal view returns (uint256) {
        return tokens[position].balanceOf(address(basket));
    }
}

/// @dev How a basket splits its money: the same for each, by the pools' depth, by a market cap or by a steadiness
contract BasketWeightingTest is BasketFixture {
    function test_anEqualBasketSpreadsTheMoneyEvenly() public {
        for (uint256 i = 0; i < 4; i++) {
            _addStock(DEEP);
        }
        Basket basket = _make(_settings(BasketWeighting.Equal, 0, 0), _stocks(0, 4));

        _deposit(basket, alice, 1000e6);
        _round(basket, 100);

        // $250 each, less the router's 0.3%, and none left over
        for (uint256 i = 0; i < 4; i++) {
            assertEq(_held(basket, i), 249_250_000);
        }
        assertEq(usdc.balanceOf(address(basket)), 0);
        assertEq(_claim(basket, alice, 0), 1000e6);
    }

    function test_aBasketKeepsTheCashItWasToldTo() public {
        for (uint256 i = 0; i < 4; i++) {
            _addStock(DEEP);
        }
        Basket basket = _make(_settings(BasketWeighting.Equal, 1000, 0), _stocks(0, 4));

        _deposit(basket, alice, 1000e6);
        _round(basket, 100);

        assertEq(usdc.balanceOf(address(basket)), 100e6);
        assertEq(_held(basket, 0), 224_325_000);
    }

    function test_aLiquidityBasketGivesMoreToTheDeeperPool() public {
        _addStock(500_000e6);
        _addStock(1_500_000e6);
        Basket basket = _make(_settings(BasketWeighting.Liquidity, 0, 0), _stocks(0, 2));

        _deposit(basket, alice, 400e6);
        _round(basket, 100);

        // Pools of $1M and $3M: a quarter and three quarters, with no number posted by anyone
        assertEq(_held(basket, 0), 99_700_000);
        assertEq(_held(basket, 1), 299_100_000);
    }

    function test_aStockWhosePoolIsTooShallowIsGivenNothing() public {
        _addStock(DEEP);
        _addStock(DEEP);
        _addStock(20_000e6);
        Basket basket = _make(_settings(BasketWeighting.Equal, 0, 100_000e6), _stocks(0, 3));

        _deposit(basket, alice, 600e6);
        _round(basket, 100);

        // Its share went to the other two
        assertEq(_held(basket, 0), 299_100_000);
        assertEq(_held(basket, 1), 299_100_000);
        assertEq(_held(basket, 2), 0);
    }

    function test_aMarketCapBasketFollowsTheReadings() public {
        for (uint256 i = 0; i < 3; i++) {
            _addStock(DEEP);
        }
        readings.set(Channels.indicator(Indicator.MarketCap, 0, address(tokens[0])), 300e6);
        readings.set(Channels.indicator(Indicator.MarketCap, 0, address(tokens[1])), 100e6);
        // The third has no reading yet, so it is given nothing
        Basket basket = _make(_settings(BasketWeighting.MarketCap, 0, 0), _stocks(0, 3));

        _deposit(basket, alice, 400e6);
        _round(basket, 100);

        assertEq(_held(basket, 0), 299_100_000);
        assertEq(_held(basket, 1), 99_700_000);
        assertEq(_held(basket, 2), 0);
    }

    // ---------------------------------------------------------------------------------------------------------------------------------- top N

    /// Five stocks worth 500, 400, 300, 200 and 100, and a basket of the largest `size` of them, weighted by what they are worth
    function _marketCapTopN(uint16 size) private returns (Basket basket) {
        for (uint256 i = 0; i < 5; i++) {
            _addStock(DEEP);
        }
        _setCaps(500e6, 400e6, 300e6, 200e6, 100e6);
        BasketSettings memory settings = _settings(BasketWeighting.MarketCap, 0, 0);
        settings.topN = size;
        basket = _make(settings, _stocks(0, 5));
    }

    function _setCaps(uint256 a, uint256 b, uint256 c, uint256 d, uint256 e) private {
        uint256[5] memory caps = [a, b, c, d, e];
        for (uint256 i = 0; i < 5; i++) {
            readings.set(Channels.indicator(Indicator.MarketCap, 0, address(tokens[i])), int256(caps[i]));
        }
    }

    function _topNRound(Basket basket, uint256 cutoff) private {
        vm.warp(block.timestamp + 1 days);
        vm.prank(keeper);
        basket.startRound(cutoff);
        while (basket.phase() != Basket.Phase.Idle) {
            vm.prank(keeper);
            basket.step(100);
        }
    }

    function test_aTopNHoldsOnlyTheLargestAndWeightsThemBySize() public {
        Basket basket = _marketCapTopN(3);

        _deposit(basket, alice, 400e6);
        _topNRound(basket, 300e6);

        // 500 : 400 : 300, and nothing in the two smallest
        assertGt(_held(basket, 0), 0);
        assertApproxEqRel(_held(basket, 0) * 400, _held(basket, 1) * 500, 0.02e18);
        assertApproxEqRel(_held(basket, 1) * 300, _held(basket, 2) * 400, 0.02e18);
        assertEq(_held(basket, 3), 0);
        assertEq(_held(basket, 4), 0);
    }

    function test_aCutoffThatIsNotTheNthScoreStopsTheRoundAndTradesNothing() public {
        Basket basket = _marketCapTopN(3);
        _deposit(basket, alice, 400e6);

        // Too high: it would leave out the third stock
        _topNRound(basket, 400e6);
        assertEq(uint256(basket.phase()), uint256(Basket.Phase.Idle));
        assertEq(basket.lastRoundAt(), 0);
        assertEq(_held(basket, 0), 0);

        // Too low: it would let a fourth stock in
        _topNRound(basket, 200e6);
        assertEq(basket.lastRoundAt(), 0);
        assertEq(_held(basket, 3), 0);

        // The right one goes through, and the deposit that waited is priced by it
        _topNRound(basket, 300e6);
        assertGt(basket.lastRoundAt(), 0);
        assertGt(_held(basket, 0), 0);
        assertGt(_claim(basket, alice, 0), 0);
    }

    function test_stocksTiedAtTheCutoffAreAllIn() public {
        Basket basket = _marketCapTopN(2);
        _setCaps(300e6, 300e6, 300e6, 100e6, 100e6);

        _deposit(basket, alice, 300e6);
        _topNRound(basket, 300e6);

        assertGt(_held(basket, 0), 0);
        assertApproxEqRel(_held(basket, 0), _held(basket, 1), 0.02e18);
        assertApproxEqRel(_held(basket, 1), _held(basket, 2), 0.02e18);
        assertEq(_held(basket, 3), 0);
    }

    function test_aTopNWithFewerStocksThanItsSizeTakesThemAll() public {
        Basket basket = _marketCapTopN(8);
        _setCaps(500e6, 400e6, 0, 0, 0);

        _deposit(basket, alice, 400e6);
        // Only two have a score, so the cutoff is the lowest a score can be
        _topNRound(basket, 1);

        assertGt(_held(basket, 0), 0);
        assertGt(_held(basket, 1), 0);
        assertEq(_held(basket, 2), 0);
    }

    function test_aStockThatFallsOutOfTheBasketIsSoldAndOneThatRisesIsBought() public {
        Basket basket = _marketCapTopN(3);
        _deposit(basket, alice, 400e6);
        _topNRound(basket, 300e6);
        assertGt(_held(basket, 2), 0);
        assertEq(_held(basket, 3), 0);

        // The third stock collapses and the fourth overtakes it
        _setCaps(500e6, 400e6, 50e6, 450e6, 100e6);
        _topNRound(basket, 400e6);

        assertEq(_held(basket, 2), 0);
        assertGt(_held(basket, 3), 0);
        assertApproxEqRel(_held(basket, 3) * 400, _held(basket, 1) * 450, 0.05e18);
    }

    function test_aTopNNeedsACutoffAndOtherBasketsRefuseOne() public {
        Basket ranked = _marketCapTopN(3);
        vm.warp(block.timestamp + 1 days);
        vm.prank(keeper);
        vm.expectRevert(Basket.NeedsCutoff.selector);
        ranked.startRound();
        vm.prank(keeper);
        vm.expectRevert(Basket.ZeroAmount.selector);
        ranked.startRound(0);

        Basket plain = _make(_settings(BasketWeighting.MarketCap, 0, 0), _stocks(0, 5));
        vm.prank(keeper);
        vm.expectRevert(Basket.NoTopN.selector);
        plain.startRound(300e6);
    }

    function test_aTopNNeedsAScoreToRankBy() public {
        for (uint256 i = 0; i < 3; i++) {
            _addStock(DEEP);
        }
        BasketSettings memory settings = _settings(BasketWeighting.Equal, 0, 0);
        settings.topN = 2;
        address[] memory list = _stocks(0, 3);
        vm.prank(curator);
        vm.expectRevert(Basket.TopNeedsRanking.selector);
        factory.create(settings, list, new uint256[](0), bytes32(0));

        settings = _settings(BasketWeighting.Liquidity, 0, 0);
        settings.topN = 5_001;
        vm.prank(curator);
        vm.expectRevert(Basket.TopTooBig.selector);
        factory.create(settings, list, new uint256[](0), bytes32(0));
    }

    function test_anInverseBasketGivesMoreToTheSteadier() public {
        _addStock(DEEP);
        _addStock(DEEP);
        readings.set(Channels.indicator(Indicator.Volatility, 60, address(tokens[0])), 1e6);
        readings.set(Channels.indicator(Indicator.Volatility, 60, address(tokens[1])), 3e6);
        Basket basket = _make(_settings(BasketWeighting.Inverse, 0, 0), _stocks(0, 2));

        _deposit(basket, alice, 400e6);
        _round(basket, 100);

        assertApproxEqAbs(_held(basket, 0), 299_100_000, 5);
        assertApproxEqAbs(_held(basket, 1), 99_700_000, 5);
    }

    function _customBasket() private returns (Basket basket) {
        for (uint256 i = 0; i < 3; i++) {
            _addStock(DEEP);
        }
        // Made with a zero for each stock, which the tests then change
        basket = _makeWith(_settings(BasketWeighting.Custom, 0, 0), _stocks(0, 3), new uint256[](3));
    }

    function _setCustom(Basket basket, uint256 a, uint256 b, uint256 c) private {
        address[] memory list = _stocks(0, 3);
        uint256[] memory weights = new uint256[](3);
        weights[0] = a;
        weights[1] = b;
        weights[2] = c;
        vm.prank(curator);
        basket.setCustomWeights(list, weights);
    }

    function test_aCustomBasketFollowsTheNumbersTheCuratorSets() public {
        Basket basket = _customBasket();
        _setCustom(basket, 300, 100, 0);

        _deposit(basket, alice, 400e6);
        _round(basket, 100);

        // 300 and 100 are three quarters and a quarter, and the stock with no number is given nothing
        assertEq(_held(basket, 0), 299_100_000);
        assertEq(_held(basket, 1), 99_700_000);
        assertEq(_held(basket, 2), 0);
    }

    function test_aCustomBasketCanBeMadeWithItsNumbers() public {
        for (uint256 i = 0; i < 3; i++) {
            _addStock(DEEP);
        }
        uint256[] memory weights = new uint256[](3);
        weights[0] = 300;
        weights[1] = 100;
        weights[2] = 0;
        Basket basket = _makeWith(_settings(BasketWeighting.Custom, 0, 0), _stocks(0, 3), weights);

        // Nothing was set afterwards: the numbers came with the basket
        assertEq(basket.customWeight(address(tokens[0])), 300);
        assertEq(basket.customWeight(address(tokens[1])), 100);

        _deposit(basket, alice, 400e6);
        _round(basket, 100);
        assertEq(_held(basket, 0), 299_100_000);
        assertEq(_held(basket, 1), 99_700_000);
        assertEq(_held(basket, 2), 0);
    }

    function test_aCustomBasketMustBeMadeWithANumberForEachStock() public {
        for (uint256 i = 0; i < 3; i++) {
            _addStock(DEEP);
        }
        address[] memory list = _stocks(0, 3);
        BasketSettings memory settings = _settings(BasketWeighting.Custom, 0, 0);

        vm.prank(curator);
        vm.expectRevert(Basket.LengthMismatch.selector);
        factory.create(settings, list, new uint256[](2), bytes32(0));

        vm.prank(curator);
        vm.expectRevert(Basket.LengthMismatch.selector);
        factory.create(settings, list, new uint256[](0), bytes32(0));
    }

    function test_numbersAreRefusedForABasketThatIsNotCustom() public {
        for (uint256 i = 0; i < 3; i++) {
            _addStock(DEEP);
        }
        vm.prank(curator);
        vm.expectRevert(Basket.NotACustomBasket.selector);
        factory.create(_settings(BasketWeighting.Equal, 0, 0), _stocks(0, 3), new uint256[](3), bytes32(0));
    }

    function test_aStockWithNoCustomNumberIsGivenNothing() public {
        Basket basket = _customBasket();
        assertEq(basket.scoreOf(address(tokens[0])), 0);

        _setCustom(basket, 5, 0, 0);
        assertEq(basket.scoreOf(address(tokens[0])), 5);
        assertEq(basket.totalScore(0, 10), 5);
    }

    function test_changingTheNumbersMovesTheBasketAtTheNextRound() public {
        Basket basket = _customBasket();
        _setCustom(basket, 300, 100, 0);
        _deposit(basket, alice, 400e6);
        _round(basket, 100);
        uint256 firstBefore = _held(basket, 0);
        uint256 secondBefore = _held(basket, 1);

        // Now they are to be equal: the first is sold down and the second bought up
        _setCustom(basket, 100, 100, 0);
        _round(basket, 100);

        assertLt(_held(basket, 0), firstBefore);
        assertGt(_held(basket, 1), secondBefore);
    }

    function test_aCustomNumberOfZeroSellsAStockOut() public {
        Basket basket = _customBasket();
        _setCustom(basket, 1, 1, 1);
        _deposit(basket, alice, 900e6);
        _round(basket, 100);
        assertGt(_held(basket, 2), 0);

        _setCustom(basket, 1, 1, 0);
        _round(basket, 100);
        assertEq(_held(basket, 2), 0);
    }

    function test_onlyTheCuratorSetsNumbers_andOnlyForACustomBasket_andOnlyForStocksInIt() public {
        Basket custom = _customBasket();
        address[] memory list = _stocks(0, 1);
        uint256[] memory weights = new uint256[](1);
        weights[0] = 7;

        vm.prank(stranger);
        vm.expectRevert(Basket.NotCurator.selector);
        custom.setCustomWeights(list, weights);

        uint256[] memory two = new uint256[](2);
        vm.prank(curator);
        vm.expectRevert(Basket.LengthMismatch.selector);
        custom.setCustomWeights(list, two);

        uint256 outside = _addStock(DEEP);
        address[] memory notIn = _stocks(outside, outside + 1);
        vm.prank(curator);
        vm.expectRevert(abi.encodeWithSelector(Basket.NotInBasket.selector, notIn[0]));
        custom.setCustomWeights(notIn, weights);

        // A basket of another type has no use for them
        Basket equal = _make(_settings(BasketWeighting.Equal, 0, 0), _stocks(0, 3));
        vm.prank(curator);
        vm.expectRevert(Basket.NotACustomBasket.selector);
        equal.setCustomWeights(list, weights);
    }

    function test_numbersCannotBeChangedWhileARoundIsOpen() public {
        Basket basket = _customBasket();
        _setCustom(basket, 1, 1, 1);
        vm.warp(block.timestamp + 1 days);
        vm.prank(keeper);
        basket.startRound();

        address[] memory list = _stocks(0, 1);
        uint256[] memory weights = new uint256[](1);
        vm.prank(curator);
        vm.expectRevert(abi.encodeWithSelector(Basket.NotIdle.selector, Basket.Phase.Valuing));
        basket.setCustomWeights(list, weights);
    }

    function test_aBasketThatReadsNeedsSomewhereToRead() public {
        _addStock(DEEP);
        BasketSettings memory settings = _settings(BasketWeighting.MarketCap, 0, 0);
        settings.readings = MockReadings(address(0));
        address[] memory list = _stocks(0, 1);
        vm.prank(curator);
        vm.expectRevert(Basket.NeedsReadings.selector);
        factory.create(settings, list, new uint256[](0), bytes32(0));
    }

    function test_theScoresAreThereToReadOffChain() public {
        _addStock(500_000e6);
        _addStock(1_500_000e6);
        Basket basket = _make(_settings(BasketWeighting.Liquidity, 0, 0), _stocks(0, 2));

        assertEq(basket.scoreOf(address(tokens[0])), 1_000_000e6);
        assertEq(basket.scoreOf(address(tokens[1])), 3_000_000e6);
        assertEq(basket.totalScore(0, 100), 4_000_000e6);
        // In pages, they add up to the same
        assertEq(basket.totalScore(0, 1) + basket.totalScore(1, 1), 4_000_000e6);
        assertEq(basket.totalScore(2, 10), 0);
    }
}

/// @dev Money in, a price that moves, a rebalance, and leaving
contract BasketRoundsTest is BasketFixture {
    Basket private basket;

    function setUp() public override {
        super.setUp();
        for (uint256 i = 0; i < 4; i++) {
            _addStock(DEEP);
        }
        basket = _make(_settings(BasketWeighting.Equal, 1000, 0), _stocks(0, 4));
    }

    // ---------------------------------------------------------------------------------------------------------- deposits
    function test_aDepositWaitsForTheRoundAndThenBuys() public {
        _deposit(basket, alice, 1000e6);

        assertEq(basket.totalSupply(), 0);
        assertEq(_held(basket, 0), 0);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(BasketDeposits.NotPriced.selector, 0));
        basket.claim(0);

        _round(basket, 100);

        assertEq(_claim(basket, alice, 0), 1000e6);
        assertEq(basket.pendingUsdc(), 0);
    }

    function test_aLaterDepositPaysWhatTheBasketIsWorthThen() public {
        _deposit(basket, alice, 600e6);
        _round(basket, 100);
        _claim(basket, alice, 0);

        // The first stock doubles, so a share is worth more than it was
        pools[0].setPrice(ROOT_200, TICK_200);
        _deposit(basket, bob, 400e6);
        _round(basket, 100);

        uint256 bobShares = _claim(basket, bob, 1);
        // $600 less 10% cash is $135 a stock, 134.595 after the router's 0.3%: cash 60, the first stock at twice that, the other three at that
        assertApproxEqAbs(basket.roundValue(), 60e6 + 5 * 134_595_000, 20);
        // Bob owns what he put in, as a share of what the basket then was. Not exactly: the virtual shares that stop a first depositor from rounding
        // the next one to nothing leave it a hair off.
        assertApproxEqRel((bobShares * basket.tradeBase()) / basket.totalSupply(), 400e6, 1e15);
        assertLt(bobShares, 400e6);
    }

    function test_aDepositCanBeTakenBackUntilItIsPriced() public {
        _deposit(basket, alice, 1000e6);

        vm.prank(alice);
        basket.cancelDeposit(0, 400e6);
        assertEq(usdc.balanceOf(alice), 9_400e6);
        assertEq(basket.pendingUsdc(), 600e6);

        _round(basket, 100);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(BasketDeposits.AlreadyPriced.selector, 0));
        basket.cancelDeposit(0, 100e6);
    }

    function test_depositsHaveALeastAndAMost() public {
        vm.prank(alice);
        vm.expectRevert(BasketDeposits.DepositTooSmall.selector);
        basket.requestDeposit(0.5e6);

        _deposit(basket, alice, 1000e6);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(BasketDeposits.OverTheCeiling.selector, 1001e6, 1000e6));
        basket.requestDeposit(1e6);
    }

    // ---------------------------------------------------------------------------------------------------------- rebalancing
    function test_aRoundSellsWhatGrewAndBuysWhatFell() public {
        _deposit(basket, alice, 800e6);
        _round(basket, 100);

        pools[0].setPrice(ROOT_200, TICK_200);
        uint256 before = _held(basket, 0);
        _round(basket, 100);

        // The first stock was 40% of what is invested and should be 25%: some was sold, and the others were topped up
        assertLt(_held(basket, 0), before);
        uint256 total = usdc.balanceOf(address(basket)) + (_held(basket, 0) * 2) + _held(basket, 1) + _held(basket, 2)
            + _held(basket, 3);
        uint256 invested = total - usdc.balanceOf(address(basket));
        assertApproxEqAbs((_held(basket, 0) * 2 * 10_000) / invested, 2500, 100);
        assertApproxEqAbs((_held(basket, 1) * 10_000) / invested, 2500, 100);
    }

    function test_aDroppedStockIsSoldOutAndThenRemoved() public {
        _deposit(basket, alice, 800e6);
        _round(basket, 100);

        vm.prank(curator);
        vm.expectRevert(abi.encodeWithSelector(Basket.NotDropped.selector, address(tokens[3])));
        basket.removeStock(address(tokens[3]));

        address[] memory drop = new address[](1);
        drop[0] = address(tokens[3]);
        vm.prank(curator);
        basket.dropStocks(drop);

        vm.prank(curator);
        vm.expectRevert(abi.encodeWithSelector(Basket.StillHeld.selector, address(tokens[3])));
        basket.removeStock(address(tokens[3]));

        _round(basket, 100);
        assertEq(_held(basket, 3), 0);
        // What it was given went to the other three
        assertGt(_held(basket, 0), 199_000_000);

        vm.prank(curator);
        basket.removeStock(address(tokens[3]));
        assertEq(basket.stockCount(), 3);
        assertFalse(basket.isStock(address(tokens[3])));
        assertEq(basket.stockAt(0), address(tokens[0]));
        assertEq(basket.stockAt(2), address(tokens[2]));
    }

    function test_aStockCanBeAddedLater() public {
        uint256 added = _addStock(DEEP);
        vm.prank(curator);
        basket.addStocks(_stocks(added, added + 1));
        assertEq(basket.stockCount(), 5);

        _deposit(basket, alice, 900e6);
        _round(basket, 100);
        // $900 less the 10% cash, over five stocks: $162 each, less the router's 0.3%
        assertEq(_held(basket, added), 161_514_000);
    }

    function test_aRoundCannotStartBeforeItsTime() public {
        _round(basket, 100);
        vm.prank(keeper);
        vm.expectRevert();
        basket.startRound();
    }

    function test_onlyTheKeeperRunsARoundAndOnlyTheCuratorChangesTheStocks() public {
        vm.prank(stranger);
        vm.expectRevert(Basket.NotKeeper.selector);
        basket.startRound();

        uint256 added = _addStock(DEEP);
        vm.prank(stranger);
        vm.expectRevert(Basket.NotCurator.selector);
        basket.addStocks(_stocks(added, added + 1));
    }

    function test_aStockThatIsNotListedOrAlreadyInCannotJoin() public {
        address[] memory unlisted = new address[](1);
        unlisted[0] = makeAddr("not a listed stock");
        vm.prank(curator);
        vm.expectRevert(abi.encodeWithSelector(Basket.NotListed.selector, unlisted[0]));
        basket.addStocks(unlisted);

        vm.prank(curator);
        vm.expectRevert(abi.encodeWithSelector(Basket.AlreadyInBasket.selector, address(tokens[0])));
        basket.addStocks(_stocks(0, 1));
    }

    // ---------------------------------------------------------------------------------------------------------- bad prices
    function test_aStockWhosePriceCannotBeTrustedIsNotBought() public {
        pools[3].setTwapTick(500);
        _deposit(basket, alice, 900e6);

        _round(basket, 100);

        // Its share went to the other three: $270 each of the $810 invested
        assertEq(_held(basket, 3), 0);
        assertEq(_held(basket, 0), 269_190_000);
    }

    function test_aHeldStockWhosePriceCannotBeTrustedStopsTheValuationNotTheExit() public {
        _deposit(basket, alice, 1000e6);
        _round(basket, 100);
        _claim(basket, alice, 0);

        pools[0].setTwapTick(500);
        vm.warp(block.timestamp + 1 days);
        vm.prank(keeper);
        basket.startRound();

        // A basket valued without a stock in it would sell shares too cheap
        vm.prank(keeper);
        vm.expectRevert(abi.encodeWithSelector(PoolPricing.PriceOutOfLine.selector, address(tokens[0])));
        basket.step(100);

        // Nobody can leave while the round is open
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Basket.NotIdle.selector, Basket.Phase.Valuing));
        basket.redeem(100e6, 10);

        // Anyone may close it once it has been open too long, and then everyone can leave
        vm.expectRevert();
        basket.abortRound();
        vm.warp(block.timestamp + 1 days);
        vm.prank(stranger);
        basket.abortRound();

        vm.prank(alice);
        basket.redeem(1000e6, 10);
        assertEq(_held(basket, 0), 0);
    }

    // ---------------------------------------------------------------------------------------------------------- leaving
    function test_aRedemptionIsPaidInPagesAndEachStockOnce() public {
        _deposit(basket, alice, 1000e6);
        _round(basket, 100);
        _claim(basket, alice, 0);

        uint256 cashBefore = usdc.balanceOf(address(basket));
        uint256[4] memory before = [_held(basket, 0), _held(basket, 1), _held(basket, 2), _held(basket, 3)];

        // 40% of the shares, two stocks at a time
        vm.prank(alice);
        basket.redeem(400e6, 2);
        (,,, uint256 paidTo, bool isOpen) = basket.redemption();
        assertTrue(isOpen);
        assertEq(paidTo, 2);
        assertEq(usdc.balanceOf(alice), 9_000e6 + (cashBefore * 400) / 1000);
        assertEq(tokens[0].balanceOf(alice), (before[0] * 400) / 1000);
        assertEq(tokens[2].balanceOf(alice), 0);

        // Someone else pays the rest
        vm.prank(stranger);
        basket.payRedemption(2);
        (,,,, isOpen) = basket.redemption();
        assertFalse(isOpen);
        assertEq(tokens[2].balanceOf(alice), (before[2] * 400) / 1000);
        assertEq(tokens[3].balanceOf(alice), (before[3] * 400) / 1000);

        // The 60% left still hold 60% of every stock
        assertEq(_held(basket, 0), before[0] - (before[0] * 400) / 1000);
        assertEq(basket.totalSupply(), 600e6);
    }

    function test_whileARedemptionIsOpenNothingElseMovesTheStocks() public {
        _deposit(basket, alice, 900e6);
        _round(basket, 100);
        _claim(basket, alice, 0);

        vm.prank(alice);
        basket.redeem(100e6, 1);

        vm.warp(block.timestamp + 1 days);
        vm.prank(keeper);
        vm.expectRevert(Basket.RedemptionIsOpen.selector);
        basket.startRound();

        vm.prank(alice);
        vm.expectRevert(Basket.RedemptionIsOpen.selector);
        basket.redeem(100e6, 1);

        // Money can still be asked to come in
        _deposit(basket, bob, 10e6);

        basket.payRedemption(10);
        vm.prank(keeper);
        basket.startRound();
    }

    function test_aTokenThatWillNotBeSentDoesNotHoldTheOthersIn() public {
        _deposit(basket, alice, 1000e6);
        _round(basket, 100);
        _claim(basket, alice, 0);

        vm.mockCallRevert(address(tokens[0]), abi.encodeWithSelector(MockToken.transfer.selector, alice), "blocked");
        vm.prank(alice);
        basket.redeem(1000e6, 10);

        (,,,, bool isOpen) = basket.redemption();
        assertFalse(isOpen);
        assertEq(tokens[0].balanceOf(alice), 0);
        assertGt(tokens[1].balanceOf(alice), 0);
    }

    // ---------------------------------------------------------------------------------------------------------- a token, and a block
    /// A stock that refuses every approval, once the basket holds it, would be unsellable. It must not stop the round for the others.
    function test_aStockThatRefusesToBeApprovedDoesNotStopTheRound() public {
        _deposit(basket, alice, 800e6);
        _round(basket, 100);

        address[] memory drop = new address[](1);
        drop[0] = address(tokens[0]);
        vm.prank(curator);
        basket.dropStocks(drop);
        vm.mockCallRevert(address(tokens[0]), abi.encodeWithSelector(MockToken.approve.selector), "paused");

        vm.warp(block.timestamp + 1 days);
        vm.prank(keeper);
        basket.startRound();
        vm.prank(keeper);
        basket.step(100); // valuing

        // The sale of the stock that will not be approved is what fails, and the rest goes on
        vm.expectEmit(true, false, false, false, address(basket));
        emit Basket.TradeFailed(address(tokens[0]));
        vm.prank(keeper);
        basket.step(100); // selling
        vm.prank(keeper);
        basket.step(100); // buying

        // It is still held, and the round finished
        assertGt(_held(basket, 0), 0);
        assertEq(uint256(basket.phase()), uint256(Basket.Phase.Idle));
    }

    function test_theBasketIsAnErc20() public {
        _deposit(basket, alice, 1000e6);
        _round(basket, 100);
        _claim(basket, alice, 0);

        assertEq(basket.name(), "Sandworm Basket");
        assertEq(basket.symbol(), "SWF");
        assertEq(basket.decimals(), 6);

        vm.prank(alice);
        basket.transfer(bob, 250e6);
        assertEq(basket.balanceOf(bob), 250e6);

        // And what the person who got it owns is a part of every stock, which they can take
        vm.prank(bob);
        basket.redeem(250e6, 10);
        assertGt(tokens[0].balanceOf(bob), 0);
    }

    function test_aStrategyHoldsABasketThroughABasketBlock() public {
        Allocation[] memory held = new BasketBlock(address(basket)).evaluate(readings);

        assertEq(held.length, 1);
        assertEq(held[0].stock, address(basket));
        assertEq(held[0].weightBps, 10_000);
    }

    function test_aBasketBlockTakesABasketFromAnyFactory() public {
        // One made by another factory, as an older or newer version would be
        BasketFactory other = new BasketFactory(registry);
        address[] memory list = _stocks(0, 1);
        vm.prank(curator);
        Basket fromOther = other.create(_settings(BasketWeighting.Equal, 0, 0), list, new uint256[](0), bytes32(0));

        assertEq(new BasketBlock(address(fromOther)).basket(), address(fromOther));
        assertEq(new BasketBlock(address(basket)).basket(), address(basket));
    }

    function test_aBasketBlockRefusesWhatIsNotABasket() public {
        // A plain token, an address with no code, and nothing
        vm.expectRevert(abi.encodeWithSelector(NotABasket.selector, address(usdc)));
        new BasketBlock(address(usdc));

        vm.expectRevert(abi.encodeWithSelector(NotABasket.selector, alice));
        new BasketBlock(alice);

        vm.expectRevert(NoStock.selector);
        new BasketBlock(address(0));
    }

    function test_aBasketGoesInAStrategyThroughABasketBlock() public {
        address spy = makeAddr("SPY");
        bytes32 price = Channels.indicator(Indicator.Price, 0, spy);
        bytes32 average = Channels.indicator(Indicator.Sma, 200, spy);
        IfBlock strategy = new IfBlock(
            new ComparisonCondition(price, Op.Greater, average), new BasketBlock(address(basket)), new CashBlock()
        );

        readings.set(price, 510e6);
        readings.set(average, 480e6);
        Allocation[] memory up = strategy.evaluate(readings);
        assertEq(up.length, 1);
        assertEq(up[0].stock, address(basket));

        readings.set(price, 450e6);
        assertEq(strategy.evaluate(readings).length, 0);
    }
}

contract BasketFactoryTest is BasketFixture {
    function test_aPersonMakesABasketAndIsItsCurator() public {
        for (uint256 i = 0; i < 3; i++) {
            _addStock(DEEP);
        }
        BasketSettings memory settings = _settings(BasketWeighting.Equal, 0, 0);
        settings.keeper = address(0);
        settings.curator = stranger;

        vm.prank(alice);
        Basket basket = factory.create(settings, _stocks(0, 3), new uint256[](0), bytes32(0));

        // Whatever the settings said, the maker is the curator, and runs it unless they named a keeper
        assertEq(basket.curator(), alice);
        assertEq(basket.keeper(), alice);
        assertEq(basket.stockCount(), 3);
        assertTrue(factory.isBasket(address(basket)));
        assertEq(factory.count(), 1);
        assertEq(factory.madeByOf(alice)[0], address(basket));
    }

    function test_aBasketIsAClone_andItsCopyAndItselfCannotBeSetUpAgain() public {
        for (uint256 i = 0; i < 3; i++) {
            _addStock(DEEP);
        }
        vm.prank(alice);
        Basket basket = factory.create(_settings(BasketWeighting.Equal, 0, 0), _stocks(0, 3), new uint256[](0), bytes32(0));

        // 45 bytes of code that hands every call to the shared copy
        assertEq(address(basket).code.length, 45);
        assertGt(factory.implementation().code.length, 10_000);

        address[] memory none = new address[](0);
        BasketSettings memory settings = _settings(BasketWeighting.Equal, 0, 0);
        settings.curator = stranger;
        vm.expectRevert(Basket.AlreadyInitialized.selector);
        basket.initialize(registry, settings, none, new uint256[](0));
        Basket shared = Basket(factory.implementation());
        vm.expectRevert(Basket.AlreadyInitialized.selector);
        shared.initialize(registry, settings, none, new uint256[](0));
    }

    function test_twoClonesDoNotShareAnything() public {
        for (uint256 i = 0; i < 4; i++) {
            _addStock(DEEP);
        }
        Basket first = _make(_settings(BasketWeighting.Equal, 0, 0), _stocks(0, 2));
        Basket second = _make(_settings(BasketWeighting.Liquidity, 500, 0), _stocks(2, 4));

        assertEq(first.stockCount(), 2);
        assertEq(second.stockCount(), 2);
        assertEq(uint256(first.weighting()), uint256(BasketWeighting.Equal));
        assertEq(uint256(second.weighting()), uint256(BasketWeighting.Liquidity));
        assertEq(first.cashBps(), 0);
        assertEq(second.cashBps(), 500);
        assertEq(address(first.usdc()), address(usdc));
        assertTrue(first.isStock(address(tokens[0])));
        assertFalse(second.isStock(address(tokens[0])));
    }

    function test_aBasketNeedsAStock() public {
        address[] memory none = new address[](0);
        BasketSettings memory settings = _settings(BasketWeighting.Equal, 0, 0);
        vm.prank(alice);
        vm.expectRevert(BasketFactory.NoStocks.selector);
        factory.create(settings, none, new uint256[](0), bytes32(0));
    }

    function test_twoBasketsFromTheSameRegistryHoldTheirOwnStocks() public {
        for (uint256 i = 0; i < 6; i++) {
            _addStock(DEEP);
        }
        Basket first = _make(_settings(BasketWeighting.Equal, 0, 0), _stocks(0, 3));
        Basket second = _make(_settings(BasketWeighting.Equal, 0, 0), _stocks(3, 6));

        _deposit(first, alice, 900e6);
        _round(first, 10);

        assertEq(_held(first, 0), 299_100_000);
        assertEq(_held(first, 3), 0);
        assertEq(_held(second, 3), 0);
        assertEq(second.totalSupply(), 0);
    }

    /// 1,200 stocks are in the basket and 200 of them are deep enough to be given a share: $5 each. Every walk is done in pages, and no transaction
    /// touches more than a page.
    function test_thousandsOfStocksAreHeldInPages() public {
        // Setting up 1,200 pools is not what is being measured, and it is more gas than a test may use
        vm.pauseGasMetering();
        uint256 total = 1_200;
        uint256 deep = 200;
        for (uint256 i = 0; i < total; i++) {
            _addStock(i < deep ? DEEP : 1_000e6);
        }
        Basket basket = _make(_settings(BasketWeighting.Equal, 0, 100_000e6), _stocks(0, 300));
        for (uint256 start = 300; start < total; start += 300) {
            vm.prank(curator);
            basket.addStocks(_stocks(start, start + 300));
        }
        assertEq(basket.stockCount(), total);
        vm.resumeGasMetering();

        _deposit(basket, alice, 1000e6);
        uint256 gasBefore = gasleft();
        _round(basket, 300);
        console.log("a whole round of 1200 stocks, 4 pages each, gas:", gasBefore - gasleft());

        _claim(basket, alice, 0);
        assertEq(basket.balanceOf(alice), 1000e6);
        // $5 of a $100 stock with 8 decimals is 5,000,000 raw units, less the router's 0.3%
        assertEq(_held(basket, 0), 4_985_000);
        assertEq(_held(basket, 199), 4_985_000);
        assertEq(_held(basket, 200), 0);

        // And she can leave, 400 stocks a transaction
        vm.prank(alice);
        gasBefore = gasleft();
        basket.redeem(1000e6, 400);
        console.log("one page of 400 stocks leaving, gas:", gasBefore - gasleft());
        (,,, uint256 paidTo,) = basket.redemption();
        assertEq(paidTo, 400);
        basket.payRedemption(400);
        basket.payRedemption(400);
        (,,,, bool isOpen) = basket.redemption();
        assertFalse(isOpen);
        assertEq(tokens[0].balanceOf(alice), 4_985_000);
        assertEq(_held(basket, 0), 0);
    }
}

/// @dev A private basket (a "basket" in the app) is for the person who made it and the accounts they name, such as their vault
contract PrivateBasketTest is BasketFixture {
    address private vault = makeAddr("vault");

    function _privateBasket() private returns (Basket basket) {
        _addStock(DEEP);
        BasketSettings memory settings = _settings(BasketWeighting.Equal, 0, 0);
        settings.isPrivate = true;
        basket = _make(settings, _stocks(0, 1));
        usdc.mint(curator, 1000e6);
        vm.prank(curator);
        usdc.approve(address(basket), type(uint256).max);
    }

    function test_onlyTheCuratorAndItsMembersCanPutMoneyIn() public {
        Basket basket = _privateBasket();

        vm.expectRevert(abi.encodeWithSelector(BasketShares.NotAHolder.selector, alice));
        _deposit(basket, alice, 100e6);

        _deposit(basket, curator, 100e6);
        vm.prank(curator);
        basket.setMember(alice, true);
        _deposit(basket, alice, 100e6);

        assertEq(basket.pendingUsdc(), 200e6);
    }

    function test_sharesCanOnlyBeSentToSomeoneWhoMayHoldThem() public {
        Basket basket = _privateBasket();
        _deposit(basket, curator, 100e6);
        _round(basket, 100);
        _claim(basket, curator, 0);

        vm.expectRevert(abi.encodeWithSelector(BasketShares.NotAHolder.selector, stranger));
        vm.prank(curator);
        basket.transfer(stranger, 1e6);

        vm.prank(curator);
        basket.approve(stranger, 1e6);
        vm.expectRevert(abi.encodeWithSelector(BasketShares.NotAHolder.selector, stranger));
        vm.prank(stranger);
        basket.transferFrom(curator, stranger, 1e6);

        vm.prank(curator);
        basket.setMember(vault, true);
        vm.prank(curator);
        basket.transfer(vault, 1e6);
        assertEq(basket.balanceOf(vault), 1e6);
    }

    function test_aRemovedMemberCanStillClaimAndLeave() public {
        Basket basket = _privateBasket();
        vm.prank(curator);
        basket.setMember(alice, true);
        _deposit(basket, alice, 100e6);
        _round(basket, 100);
        vm.prank(curator);
        basket.setMember(alice, false);

        uint256 shares = _claim(basket, alice, 0);
        vm.prank(alice);
        basket.redeem(shares, 100);

        assertEq(basket.balanceOf(alice), 0);
        assertGt(tokens[0].balanceOf(alice), 0);
    }

    function test_onlyTheCuratorNamesMembers() public {
        Basket basket = _privateBasket();

        vm.expectRevert(Basket.NotCurator.selector);
        vm.prank(stranger);
        basket.setMember(stranger, true);
    }

    function test_anyoneCanPutMoneyInAPublicBasket() public {
        _addStock(DEEP);
        Basket basket = _make(_settings(BasketWeighting.Equal, 0, 0), _stocks(0, 1));

        _deposit(basket, alice, 100e6);

        assertFalse(basket.isPrivate());
        assertEq(basket.pendingUsdc(), 100e6);
    }
}
