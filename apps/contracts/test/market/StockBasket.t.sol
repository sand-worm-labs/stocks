// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";

import {IERC20Minimal} from "../../src/interfaces/IERC20Minimal.sol";
import {StockBasket} from "../../src/testnet/market/StockBasket.sol";
import {StockPool} from "../../src/testnet/market/StockPool.sol";
import {StockPoolFactory} from "../../src/testnet/market/StockPoolFactory.sol";
import {StockRouter} from "../../src/testnet/market/StockRouter.sol";
import {TestStock} from "../../src/testnet/market/TestStock.sol";
import {TestUSDC} from "../../src/testnet/market/TestUSDC.sol";

contract StockBasketTest is Test {
    int24 private constant TICK_SPACING = 10;
    bytes32 private constant REF = keccak256("a strategy");

    TestUSDC private usdc;
    StockBasket private basket;
    TestStock private first;
    TestStock private second;
    address private person = makeAddr("person");

    function setUp() public {
        usdc = new TestUSDC();
        StockPoolFactory factory = new StockPoolFactory();
        StockRouter router = new StockRouter(factory);
        factory.setRouter(address(router));
        basket = new StockBasket(IERC20Minimal(address(usdc)), router, TICK_SPACING);
        first = _stockWithPool(factory, "FIRSTc");
        second = _stockWithPool(factory, "SECONDc");
        usdc.mint(person, 1_000e6);
    }

    function test_BuyPaysFromTheSenderAndSendsThemTheStocks() public {
        vm.startPrank(person);
        usdc.approve(address(basket), 300e6);
        basket.buy(REF, _legs(200e6, 100e6), block.timestamp);
        vm.stopPrank();

        assertEq(usdc.balanceOf(person), 700e6);
        assertGt(first.balanceOf(person), second.balanceOf(person));
        assertGt(second.balanceOf(person), 0);
        _assertHoldsNothing();
    }

    function test_SellReturnsTheUsdcToTheSender() public {
        vm.startPrank(person);
        usdc.approve(address(basket), 300e6);
        basket.buy(REF, _legs(200e6, 100e6), block.timestamp);
        uint256 held = first.balanceOf(person);
        first.approve(address(basket), held);

        StockBasket.Leg[] memory legs = new StockBasket.Leg[](1);
        legs[0] = StockBasket.Leg(address(first), held, 199e6);
        basket.sell(REF, legs, block.timestamp);
        vm.stopPrank();

        assertEq(first.balanceOf(person), 0);
        assertGt(usdc.balanceOf(person), 899e6);
        _assertHoldsNothing();
    }

    function test_OneLegBelowItsMinimumUndoesAllOfThem() public {
        StockBasket.Leg[] memory legs = _legs(200e6, 100e6);
        legs[1].minOut = type(uint256).max;

        vm.startPrank(person);
        usdc.approve(address(basket), 300e6);
        vm.expectRevert();
        basket.buy(REF, legs, block.timestamp);
        vm.stopPrank();

        assertEq(usdc.balanceOf(person), 1_000e6);
        assertEq(first.balanceOf(person), 0);
    }

    function test_AnAllowanceCannotBeSpentByAnyoneElse() public {
        vm.prank(person);
        usdc.approve(address(basket), type(uint256).max);

        vm.prank(makeAddr("stranger"));
        vm.expectRevert();
        basket.buy(REF, _legs(200e6, 100e6), block.timestamp);

        assertEq(usdc.balanceOf(person), 1_000e6);
    }

    function test_NoLegsIsRefused() public {
        vm.expectRevert(StockBasket.NothingToTrade.selector);
        basket.buy(REF, new StockBasket.Leg[](0), block.timestamp);
    }

    // A pool worth 100,000 USDC a side, at one USDC for one unit of the stock
    function _stockWithPool(StockPoolFactory factory, string memory symbol) private returns (TestStock stock) {
        stock = new TestStock(symbol, symbol);
        StockPool pool = StockPool(factory.createPool(address(stock), address(usdc), TICK_SPACING, 5));
        stock.mint(address(pool), 100_000e8);
        usdc.mint(address(pool), 100_000e6);
        pool.sync();
    }

    function _legs(uint256 firstIn, uint256 secondIn) private view returns (StockBasket.Leg[] memory legs) {
        legs = new StockBasket.Leg[](2);
        legs[0] = StockBasket.Leg(address(first), firstIn, 0);
        legs[1] = StockBasket.Leg(address(second), secondIn, 0);
    }

    function _assertHoldsNothing() private view {
        assertEq(usdc.balanceOf(address(basket)), 0);
        assertEq(first.balanceOf(address(basket)), 0);
        assertEq(second.balanceOf(address(basket)), 0);
    }
}
