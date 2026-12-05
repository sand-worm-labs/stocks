// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {StrategyFund} from "../src/fund/StrategyFund.sol";
import {BasketShares} from "../src/basket/BasketShares.sol";
import {StrategyVault} from "../src/vault/StrategyVault.sol";
import {VaultFixture} from "./StrategyVault.t.sol";

contract StrategyFundTest is VaultFixture {
    StrategyFund private fund;
    StrategyVault private pooled;
    address private alice = makeAddr("alice");
    address private bob = makeAddr("bob");

    function setUp() public override {
        super.setUp();
        fund = _fund(baseRules());
        pooled = fund.vault();
        _give(alice);
        _give(bob);
    }

    function _fund(StrategyVault.Rules memory rules) private returns (StrategyFund) {
        StrategyVault.StockSetup[] memory setups = new StrategyVault.StockSetup[](2);
        setups[0] = StrategyVault.StockSetup(address(nvda), address(nvdaPool), address(router), 10);
        setups[1] = StrategyVault.StockSetup(address(aapl), address(aaplPool), address(router), 10);
        return new StrategyFund(address(this), "Steady", "STDY", callbackProxy, address(usdc), executor, rules, setups, noMoreRules());
    }

    function _give(address person) private {
        usdc.mint(person, 1_000e6);
        vm.prank(person);
        usdc.approve(address(fund), type(uint256).max);
    }

    function _invest(address person, uint256 amount) private returns (uint256 shares) {
        vm.prank(person);
        shares = fund.invest(amount, 0);
    }

    function _buyNvda(uint256 usdcIn) private {
        vm.prank(executor);
        pooled.buy(address(nvda), usdcIn, _floor(usdcIn));
    }

    function test_anyoneCanInvest_andTheMoneyGoesToOneVault() public {
        uint256 aliceShares = _invest(alice, 100e6);
        uint256 bobShares = _invest(bob, 100e6);

        assertEq(pooled.owner(), address(fund));
        assertEq(pooled.totalValue(), 200e6);
        assertEq(aliceShares, 100e6 - fund.LOCKED_SHARES());
        assertEq(bobShares, 100e6);
    }

    function test_aLaterInvestorPaysWhatAShareIsWorthNow() public {
        _invest(alice, 100e6);
        usdc.mint(address(pooled), 100e6); // the vault doubles

        assertEq(_invest(bob, 100e6), 50e6);
    }

    function test_leavingPaysTheSamePartOfEverything() public {
        _invest(alice, 200e6);
        uint256 bobShares = _invest(bob, 200e6);
        _buyNvda(100e6);

        uint256 supply = fund.totalSupply();
        uint256 usdcDue = (usdc.balanceOf(address(pooled)) * bobShares) / supply;
        uint256 nvdaDue = (nvda.balanceOf(address(pooled)) * bobShares) / supply;
        uint256 before = usdc.balanceOf(bob);

        vm.prank(bob);
        fund.leave(bobShares);

        assertEq(usdc.balanceOf(bob) - before, usdcDue);
        assertEq(nvda.balanceOf(bob), nvdaDue);
        assertEq(fund.balanceOf(bob), 0);
    }

    function test_someoneLeavingAfterAGainDoesNotLookLikeAFall() public {
        _invest(alice, 200e6);
        uint256 bobShares = _invest(bob, 200e6);
        _buyNvda(200e6);
        _setPrice(nvdaPool, ROOT_200, TICK_200);
        pooled.poke();

        vm.prank(bob);
        fund.leave(bobShares);

        assertApproxEqAbs(pooled.highWatermark(), pooled.totalValue(), 10);
        vm.prank(executor);
        vm.expectRevert(StrategyVault.ConditionNotMet.selector);
        pooled.exitAll();
    }

    function test_someoneInvestingAfterAFallDoesNotHideIt() public {
        _invest(alice, 200e6);
        _buyNvda(100e6);
        _setPrice(nvdaPool, ROOT_50, TICK_50);
        uint256 fall = (pooled.totalValue() * 1e18) / pooled.highWatermark();

        _invest(bob, 200e6);

        assertApproxEqRel((pooled.totalValue() * 1e18) / pooled.highWatermark(), fall, 1e12);
    }

    function test_theBudgetIsTheMostTheWholeFundTakes() public {
        _invest(alice, 500e6);

        vm.prank(bob);
        vm.expectPartialRevert(StrategyVault.OverBudget.selector);
        fund.invest(1e6, 0);
    }

    function test_refusesFewerSharesThanAskedFor() public {
        _invest(alice, 100e6);

        vm.prank(bob);
        vm.expectPartialRevert(StrategyFund.TooFewShares.selector);
        fund.invest(100e6, 100e6 + 1);
    }

    function test_noOneCanTakeMoreThanTheirShares() public {
        _invest(alice, 100e6);

        vm.prank(bob);
        vm.expectRevert(BasketShares.NotEnoughShares.selector);
        fund.leave(1);
    }

    function test_onlyTheManagerChangesWhoTrades() public {
        vm.prank(alice);
        vm.expectRevert(StrategyFund.NotTheManager.selector);
        fund.setExecutor(alice);

        fund.setExecutor(bob);
        assertEq(pooled.executor(), bob);
    }

    function test_theVaultTakesOrdersFromTheFundOnly() public {
        vm.expectRevert(StrategyVault.NotOwner.selector);
        pooled.withdrawPart(1, 1, address(this));
    }

    function test_refusesRulesThatWaitForAnApproval() public {
        StrategyVault.Rules memory rules = baseRules();
        rules.approvalRequired = true;

        vm.expectRevert(StrategyFund.NeedsNoApproval.selector);
        _fund(rules);
    }
}
