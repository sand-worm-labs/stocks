// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {Vm} from "forge-std/Vm.sol";

import {StrategyVault} from "../src/vault/StrategyVault.sol";
import {TradingCalendar} from "../src/vault/TradingCalendar.sol";
import {VaultExtras} from "../src/vault/VaultExtras.sol";
import {VaultFixture} from "./StrategyVault.t.sol";

/// @dev Every rule a strategy can have, in a vault: what it lets through and what it refuses
contract VaultRulesTest is VaultFixture {
    address internal rc = makeAddr("reactiveContract");
    // Monday 7 December 2026, 15:00 in New York
    uint256 internal constant MONDAY = 1796673600;
    uint8 internal constant BUY_OPEN = 1;
    uint8 internal constant SELL_DUE = 2;
    uint8 internal constant FALL_DUE = 3;

    function setUp() public override {
        vm.warp(MONDAY);
        super.setUp();
    }

    function _made(StrategyVault.Rules memory rules, VaultExtras.MoreRules memory more)
        internal
        returns (StrategyVault made)
    {
        made = _bare(rules, more);
        usdc.approve(address(made), type(uint256).max);
        made.setReactive(rc);
    }

    function _bare(StrategyVault.Rules memory rules, VaultExtras.MoreRules memory more)
        internal
        returns (StrategyVault)
    {
        StrategyVault.StockSetup[] memory setups = new StrategyVault.StockSetup[](2);
        setups[0] = StrategyVault.StockSetup(address(nvda), address(nvdaPool), address(router), 10);
        setups[1] = StrategyVault.StockSetup(address(aapl), address(aaplPool), address(router), 10);
        return new StrategyVault(address(this), callbackProxy, address(usdc), executor, rules, setups, more);
    }

    function _plain() internal pure returns (StrategyVault.Rules memory rules) {
        rules = baseRules();
        rules.stopLossBps = 0;
        rules.takeProfitBps = 0;
        rules.portfolioStopBps = 0;
    }

    function _tick(StrategyVault made) internal {
        vm.prank(callbackProxy);
        made.onReactiveCallback(rc);
    }

    /// @dev As the callback proxy delivers one, a second after the last so that it is the newer answer
    function _signal(StrategyVault made, uint8 code, int256 value) internal {
        vm.warp(vm.getBlockTimestamp() + 1);
        _deliver(made, code, value, uint64(vm.getBlockTimestamp()));
    }

    function _deliver(StrategyVault made, uint8 code, int256 value, uint64 asOf) internal {
        vm.prank(callbackProxy);
        made.onReactiveSignal(rc, address(nvda), code, value, asOf);
    }

    function _funded(VaultExtras.MoreRules memory more) internal returns (StrategyVault made) {
        made = _made(_plain(), more);
        made.deposit(100e6);
        _tick(made);
    }

    function _none() internal pure returns (VaultExtras.MoreRules memory more) {}

    function _held(StrategyVault made) internal view returns (uint256) {
        return nvda.balanceOf(address(made));
    }

    function _price(uint160 root, int24 tick) internal {
        nvdaPool.setPrice(root, tick);
    }

    // -------------------------------------------------------------------------------------------------------------- buying

    function test_theCallbackPutsADepositIntoTheStocksInEqualParts() public {
        StrategyVault made = _funded(_none());
        // $50 into each at $100, less the router's 0.3%
        assertEq(_held(made), 49_850_000);
        assertEq(aapl.balanceOf(address(made)), 49_850_000);
        assertEq(usdc.balanceOf(address(made)), 0);
        assertEq(made.owed(address(nvda)), 0);
    }

    function test_budget_refusesADepositPastIt() public {
        StrategyVault made = _made(_plain(), _none());
        vm.expectPartialRevert(StrategyVault.OverBudget.selector);
        made.deposit(501e6);
    }

    function test_maxWeight_leavesABuyThatWouldPassItWaiting() public {
        StrategyVault.Rules memory rules = _plain();
        rules.maxWeightBps = 1000;
        StrategyVault made = _made(rules, _none());
        made.deposit(100e6);
        _tick(made);
        assertEq(_held(made), 0);
        assertEq(made.owed(address(nvda)), 50e6);
    }

    function test_minLiquidity_buysNothingFromAThinPool() public {
        StrategyVault.Rules memory rules = _plain();
        rules.minPoolDepth = 2_000_000e6;
        StrategyVault made = _made(rules, _none());
        made.deposit(100e6);
        _tick(made);
        assertEq(_held(made), 0);
    }

    function test_approval_waitsForTheOwnersOkAndSpendsNoMoreThanIt() public {
        StrategyVault.Rules memory rules = _plain();
        rules.approvalRequired = true;
        StrategyVault made = _made(rules, _none());
        made.deposit(100e6);
        _tick(made);
        assertEq(_held(made), 0);

        made.approveBuying(30e6);
        _tick(made);
        assertEq(usdc.balanceOf(address(made)), 70e6);
        assertEq(made.approvedToBuy(), 0);
    }

    function test_maxPerBuy_refusesALargerDeposit() public {
        VaultExtras.MoreRules memory more;
        more.maxPerBuy = 40e6;
        StrategyVault made = _made(_plain(), more);
        vm.expectPartialRevert(VaultExtras.OverMaxPerBuy.selector);
        made.deposit(41e6);
        made.deposit(40e6);
    }

    function test_maxInvested_stopsBuyingAtTheCap() public {
        VaultExtras.MoreRules memory more;
        more.maxInvested = 60e6;
        StrategyVault made = _funded(more);
        assertEq(usdc.balanceOf(address(made)), 40e6);

        vm.prank(executor);
        vm.expectPartialRevert(VaultExtras.OverMaxInvested.selector);
        made.buy(address(aapl), 10e6, _floor(10e6));
    }

    function test_limitBuy_buysOnlyAtOrUnderThePrice() public {
        VaultExtras.MoreRules memory more;
        more.limitBuy = new uint256[](2);
        more.limitBuy[0] = 90e6;
        StrategyVault made = _funded(more);
        assertEq(_held(made), 0);
        assertGt(aapl.balanceOf(address(made)), 0);

        _price(ROOT_75, TICK_75);
        _tick(made);
        assertGt(_held(made), 0);
    }

    function test_buySignal_opensTheBuyAtOnce_forItsStockOnly() public {
        VaultExtras.MoreRules memory more;
        more.buyNeedsSignal = true;
        StrategyVault made = _funded(more);
        assertEq(_held(made), 0);

        _signal(made, BUY_OPEN, 1);
        assertGt(_held(made), 0);
        assertEq(aapl.balanceOf(address(made)), 0);
    }

    function test_aSignalCountsForADayFromWhenItWasWorkedOut() public {
        VaultExtras.MoreRules memory more;
        more.buyNeedsSignal = true;
        StrategyVault made = _made(_plain(), more);
        _signal(made, BUY_OPEN, 1);
        vm.warp(block.timestamp + 1 days + 1);
        made.deposit(100e6);
        _tick(made);
        assertEq(_held(made), 0);

        // One that took more than a day to arrive opens nothing
        _deliver(made, BUY_OPEN, 1, uint64(block.timestamp - 1 days - 1));
        assertEq(_held(made), 0);

        _signal(made, BUY_OPEN, 1);
        assertGt(_held(made), 0);
    }

    function test_anOlderSignalNeverReplacesANewerOne() public {
        VaultExtras.MoreRules memory more;
        more.buyNeedsSignal = true;
        StrategyVault made = _made(_plain(), more);
        uint64 now_ = uint64(block.timestamp);
        _deliver(made, BUY_OPEN, 0, now_);

        _deliver(made, BUY_OPEN, 1, now_ - 1);
        _deliver(made, BUY_OPEN, 1, now_);

        (uint64 asOf,, bool isYes,) = made.signalOf(address(nvda), BUY_OPEN);
        assertEq(asOf, now_);
        assertFalse(isYes);
    }

    function test_refusesASignalItCanNotRead() public {
        StrategyVault made = _made(_plain(), _none());
        uint64 now_ = uint64(block.timestamp);

        vm.startPrank(callbackProxy);
        vm.expectPartialRevert(VaultExtras.UnknownSignal.selector);
        made.onReactiveSignal(rc, address(nvda), 0, 1, now_);
        vm.expectPartialRevert(VaultExtras.UnknownSignal.selector);
        made.onReactiveSignal(rc, address(nvda), 4, 1, now_);
        vm.expectPartialRevert(VaultExtras.NotYesOrNo.selector);
        made.onReactiveSignal(rc, address(nvda), BUY_OPEN, 2, now_);
        vm.expectPartialRevert(VaultExtras.NotYesOrNo.selector);
        made.onReactiveSignal(rc, address(nvda), BUY_OPEN, -1, now_);
        vm.expectPartialRevert(VaultExtras.SignalFromTheFuture.selector);
        made.onReactiveSignal(rc, address(nvda), BUY_OPEN, 1, now_ + 6 minutes);
        vm.expectPartialRevert(StrategyVault.NotListed.selector);
        made.onReactiveSignal(rc, address(usdc), BUY_OPEN, 1, now_);
        vm.stopPrank();
    }

    function test_aSignalGetsInOnlyThroughTheOwnersReactiveContract() public {
        VaultExtras.MoreRules memory more;
        more.sellsOnSignal = true;
        StrategyVault made = _funded(more);
        uint64 now_ = uint64(block.timestamp);

        vm.prank(executor);
        vm.expectRevert("Authorized sender only");
        made.onReactiveSignal(rc, address(nvda), SELL_DUE, 1, now_);

        // Another person's reactive contract, through the same proxy
        vm.prank(callbackProxy);
        vm.expectPartialRevert(StrategyVault.NotTheReactiveContract.selector);
        made.onReactiveSignal(stranger, address(nvda), SELL_DUE, 1, now_);

        // The owner's off switch
        made.setReactive(address(0));
        vm.prank(callbackProxy);
        vm.expectPartialRevert(StrategyVault.NotTheReactiveContract.selector);
        made.onReactiveSignal(rc, address(nvda), SELL_DUE, 1, now_);
        assertGt(_held(made), 0);
    }

    function test_schedule_buysOnlyOnItsDay_theMoneyWaits() public {
        VaultExtras.MoreRules memory more;
        // Every Tuesday
        more.schedule = TradingCalendar.Schedule(2, 0, 2, 0, 0, 0);
        StrategyVault made = _funded(more);
        assertEq(_held(made), 0);
        assertFalse(made.isBuyingDay());

        vm.prank(executor);
        vm.expectRevert(VaultExtras.NotATradingDay.selector);
        made.buy(address(nvda), 10e6, _floor(10e6));

        vm.warp(MONDAY + 1 days);
        assertTrue(made.isBuyingDay());
        _tick(made);
        assertGt(_held(made), 0);
    }

    // -------------------------------------------------------------------------------------------------------------- selling

    function test_stopLoss_sells_andNewMoneyDoesNotBuyItBack() public {
        StrategyVault.Rules memory rules = _plain();
        rules.stopLossBps = 2000;
        StrategyVault made = _made(rules, _none());
        made.deposit(100e6);
        _tick(made);

        _price(ROOT_75, TICK_75);
        _tick(made);
        assertEq(_held(made), 0);
        assertTrue(made.isSoldOut(address(nvda)));

        made.deposit(20e6);
        assertEq(made.owed(address(nvda)), 0);
        assertEq(made.owed(address(aapl)), 20e6);
    }

    function test_takeProfit_sellsAfterTheRise() public {
        StrategyVault.Rules memory rules = _plain();
        rules.takeProfitBps = 5000;
        StrategyVault made = _made(rules, _none());
        made.deposit(100e6);
        _tick(made);
        _price(ROOT_200, TICK_200);
        _tick(made);
        assertEq(_held(made), 0);
    }

    function test_trailingStop_isMeasuredFromTheHighestPrice() public {
        VaultExtras.MoreRules memory more;
        more.trailingStopBps = 2000;
        StrategyVault made = _funded(more);
        _price(ROOT_200, TICK_200);
        _tick(made);
        assertGt(_held(made), 0);

        // Back to $100: no loss on what was paid, half off the high
        _price(ROOT_100, TICK_100);
        _tick(made);
        assertEq(_held(made), 0);
    }

    function test_limitSell_sellsAtThePrice() public {
        VaultExtras.MoreRules memory more;
        more.limitSell = new uint256[](2);
        more.limitSell[0] = 150e6;
        StrategyVault made = _funded(more);
        assertGt(_held(made), 0);
        _price(ROOT_200, TICK_200);
        _tick(made);
        assertEq(_held(made), 0);
        assertGt(aapl.balanceOf(address(made)), 0);
    }

    function test_minHold_holdsBackProfitTaking_neverAStop() public {
        StrategyVault.Rules memory rules = _plain();
        rules.takeProfitBps = 5000;
        rules.stopLossBps = 2000;
        VaultExtras.MoreRules memory more;
        more.minHoldSeconds = 30 days;
        StrategyVault made = _made(rules, more);
        made.deposit(100e6);
        _tick(made);

        _price(ROOT_200, TICK_200);
        _tick(made);
        assertGt(_held(made), 0);

        vm.warp(block.timestamp + 30 days);
        _tick(made);
        assertEq(_held(made), 0);

        // A loss does not wait
        aaplPool.setPrice(ROOT_75, TICK_75);
        StrategyVault second = _made(rules, more);
        second.deposit(100e6);
        _tick(second);
        aaplPool.setPrice(ROOT_50, TICK_50);
        _tick(second);
        assertEq(aapl.balanceOf(address(second)), 0);
    }

    function test_sellBy_sellsEverythingFromTheDate_andBuysNoMore() public {
        VaultExtras.MoreRules memory more;
        more.sellAfter = uint64(MONDAY + 1 days);
        StrategyVault made = _funded(more);
        assertGt(_held(made), 0);

        vm.warp(MONDAY + 1 days);
        _tick(made);
        assertEq(_held(made), 0);
        assertEq(aapl.balanceOf(address(made)), 0);
        assertFalse(made.isBuyingDay());
    }

    function test_sellWhen_sellsAsSoonAsTheSignalArrives() public {
        VaultExtras.MoreRules memory more;
        more.sellsOnSignal = true;
        StrategyVault made = _funded(more);
        _tick(made);
        assertGt(_held(made), 0);

        _signal(made, SELL_DUE, 1);
        assertEq(_held(made), 0);
        assertGt(aapl.balanceOf(address(made)), 0);
    }

    function test_aSellSignalTheOwnerNeverAskedForSellsNothing() public {
        StrategyVault made = _funded(_none());
        _signal(made, SELL_DUE, 1);
        _signal(made, FALL_DUE, 1);
        assertGt(_held(made), 0);
    }

    function test_sellOnFall_sellsItsShareOncePerSignal_andAtMostOnceADay() public {
        VaultExtras.MoreRules memory more;
        more.fallSellBps = 5000;
        StrategyVault made = _funded(more);
        uint256 before = _held(made);

        _signal(made, FALL_DUE, 1);
        uint256 half = before - before / 2;
        assertEq(_held(made), half);
        assertEq(made.costBasis(address(nvda)), 25e6);

        // Sent again while still yes: no second sale
        _signal(made, FALL_DUE, 1);
        assertEq(_held(made), half);

        // Off and on again within the day: still none
        _signal(made, FALL_DUE, 0);
        _signal(made, FALL_DUE, 1);
        assertEq(_held(made), half);

        vm.warp(block.timestamp + 1 days);
        _signal(made, FALL_DUE, 0);
        _signal(made, FALL_DUE, 1);
        assertLt(_held(made), half);
    }

    // -------------------------------------------------------------------------------------------- what our keys can not do

    function test_theExecutorBuysNoMoreThanIsWaiting() public {
        StrategyVault made = _made(_plain(), _none());
        made.deposit(100e6);

        vm.prank(executor);
        vm.expectRevert(abi.encodeWithSelector(StrategyVault.MoreThanWaiting.selector, 51e6, 50e6));
        made.buy(address(nvda), 51e6, _floor(51e6));
    }

    function test_theExecutorCanNotBuyBackWhatARuleSold() public {
        StrategyVault.Rules memory rules = _plain();
        rules.stopLossBps = 2000;
        StrategyVault made = _made(rules, _none());
        made.deposit(100e6);
        _tick(made);
        _price(ROOT_75, TICK_75);
        _tick(made);
        assertGt(usdc.balanceOf(address(made)), 0);

        vm.prank(executor);
        vm.expectPartialRevert(StrategyVault.MoreThanWaiting.selector);
        made.buy(address(nvda), 10e6, 0);
    }

    function test_theExecutorCanNotSellAtWill() public {
        StrategyVault made = _funded(_none());
        uint256 held = _held(made);

        vm.prank(executor);
        (bool isSold,) =
            address(made).call(abi.encodeWithSignature("sell(address,uint256,uint256)", address(nvda), held, 0));

        assertFalse(isSold);
        assertEq(_held(made), held);
    }

    /// @dev Whatever our two keys ask for, in whatever order and at whatever price, no more is ever spent on buying than the owner put in
    function testFuzz_noOrderOfCallsSpendsADepositTwice(uint256[16] memory steps) public {
        StrategyVault.Rules memory rules = _plain();
        rules.stopLossBps = 2000;
        rules.takeProfitBps = 5000;
        VaultExtras.MoreRules memory more;
        more.sellsOnSignal = true;
        more.fallSellBps = 5000;
        StrategyVault made = _made(rules, more);
        made.deposit(100e6);

        vm.recordLogs();
        for (uint256 i = 0; i < steps.length; i++) {
            _step(made, steps[i]);
        }
        assertLe(_spentBuying(vm.getRecordedLogs()), 100e6);
    }

    function _step(StrategyVault made, uint256 seed) private {
        uint256 kind = seed % 6;
        if (kind == 0) _tick(made);
        if (kind == 1) _signal(made, uint8(1 + (seed >> 8) % 3), int256((seed >> 16) % 2));
        if (kind == 2) {
            uint256 amount = 1e6 + (seed >> 8) % 60e6;
            // The least to accept at $100, and then at $75: whichever the price is now, one of them is asked
            _tryBuy(made, amount, _floor(amount));
            _tryBuy(made, amount, (amount * 132) / 100);
        }
        if (kind == 3) {
            vm.prank(executor);
            try made.exitStock(address(nvda)) {} catch {}
        }
        if (kind == 4) _price(ROOT_75, TICK_75);
        if (kind == 5) _price(ROOT_100, TICK_100);
        if ((seed >> 32) % 4 == 0) vm.warp(vm.getBlockTimestamp() + 1 days);
    }

    function _tryBuy(StrategyVault made, uint256 amount, uint256 minOut) private {
        vm.prank(executor);
        try made.buy(address(nvda), amount, minOut) {} catch {}
    }

    function _spentBuying(Vm.Log[] memory logs) private pure returns (uint256 spent) {
        for (uint256 i = 0; i < logs.length; i++) {
            if (logs[i].topics[0] != StrategyVault.Bought.selector) continue;
            (uint256 usdcSpent,) = abi.decode(logs[i].data, (uint256, uint256));
            spent += usdcSpent;
        }
    }

    function test_portfolioStop_throughTheCallback_sellsAllAndPauses() public {
        StrategyVault.Rules memory rules = _plain();
        rules.portfolioStopBps = 2000;
        rules.pauseSeconds = 7 days;
        StrategyVault made = _made(rules, _none());
        made.deposit(100e6);
        _tick(made);
        _price(ROOT_50, TICK_50);
        aaplPool.setPrice(ROOT_50, TICK_50);
        _tick(made);
        assertEq(_held(made), 0);
        assertEq(made.pausedUntil(), block.timestamp + 7 days);
    }

    function test_aLargeExitGoesInPieces_thePoolCanTake() public {
        StrategyVault.Rules memory rules = _plain();
        rules.stopLossBps = 2000;
        StrategyVault made = _made(rules, _none());
        made.deposit(100e6);
        _tick(made);
        uint256 held = _held(made);
        // A shallow pool: it holds 20 tokens, so one piece is about 0.1 of a token
        deal(address(nvda), address(nvdaPool), 0);
        nvdaPool.setPrice(ROOT_75, TICK_75);
        nvda.mint(address(nvdaPool), 0);
        _shrinkPool(20e8);

        _tick(made);
        assertGt(_held(made), 0);
        assertLt(_held(made), held);
        // It carries on even if the price comes back: the stop has fired
        _price(ROOT_100, TICK_100);
        for (uint256 i = 0; i < 10; i++) {
            _tick(made);
        }
        assertEq(_held(made), 0);
    }

    function _shrinkPool(uint256 stock) private {
        uint256 held = nvda.balanceOf(address(nvdaPool));
        vm.prank(address(nvdaPool));
        nvda.transfer(address(1), held);
        nvda.mint(address(nvdaPool), stock);
    }

    function test_theOwnerCanStillTakeEverythingOut_whateverTheRules() public {
        VaultExtras.MoreRules memory more;
        more.minHoldSeconds = 365 days;
        StrategyVault made = _funded(more);
        made.withdrawPart(1, 1, owner);
        assertEq(_held(made), 0);
    }

    function test_refusesRulesThatCanNeverWork() public {
        VaultExtras.MoreRules memory more;
        more.trailingStopBps = 10_000;
        vm.expectPartialRevert(VaultExtras.ShareOutOfRange.selector);
        _bare(_plain(), more);

        more.trailingStopBps = 0;
        more.schedule = TradingCalendar.Schedule(2, 0, 0, 0, 0, 0);
        vm.expectRevert(TradingCalendar.BadSchedule.selector);
        _bare(_plain(), more);

        more.schedule = TradingCalendar.Schedule(0, 0, 0, 0, 0, 0);
        more.limitBuy = new uint256[](1);
        vm.expectRevert(VaultExtras.LimitsDoNotMatchStocks.selector);
        _bare(_plain(), more);
    }
}
