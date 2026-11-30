// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";

import {CashFaucet, ICash} from "../../src/testnet/market/CashFaucet.sol";
import {TestUSDC} from "../../src/testnet/market/TestUSDC.sol";

contract CashFaucetTest is Test {
    uint256 private constant AMOUNT = 10_000e6;
    uint256 private constant STOCK = 10 * AMOUNT;
    uint256 private constant BASE_SEPOLIA = 84532;

    address private person = makeAddr("person");
    address private other = makeAddr("other");
    TestUSDC private usdc;
    CashFaucet private faucet;

    function setUp() public {
        vm.chainId(BASE_SEPOLIA);
        vm.warp(1_000_000);
        usdc = new TestUSDC();
        faucet = new CashFaucet(ICash(address(usdc)), AMOUNT);
        usdc.mint(address(faucet), STOCK);
    }

    function test_givesTheAmountToTheCaller() public {
        vm.prank(person);
        faucet.claim();

        assertEq(usdc.balanceOf(person), AMOUNT);
        assertEq(faucet.remaining(), STOCK - AMOUNT);
        assertEq(faucet.lastClaim(person), block.timestamp);
    }

    function test_announcesTheClaim() public {
        vm.expectEmit(true, false, false, true);
        emit CashFaucet.Claimed(person, AMOUNT, block.timestamp);
        vm.prank(person);
        faucet.claim();
    }

    function test_asksForADayBetweenClaims() public {
        vm.startPrank(person);
        faucet.claim();

        vm.expectRevert(abi.encodeWithSelector(CashFaucet.ComeBackLater.selector, block.timestamp + 1 days));
        faucet.claim();

        vm.warp(block.timestamp + 1 days - 1);
        vm.expectRevert(abi.encodeWithSelector(CashFaucet.ComeBackLater.selector, 1_000_000 + 1 days));
        faucet.claim();

        vm.warp(1_000_000 + 1 days);
        faucet.claim();
        vm.stopPrank();

        assertEq(usdc.balanceOf(person), 2 * AMOUNT);
    }

    function test_eachAccountHasItsOwnDay() public {
        vm.prank(person);
        faucet.claim();
        vm.prank(other);
        faucet.claim();

        assertEq(usdc.balanceOf(other), AMOUNT);
        assertEq(faucet.nextClaim(other), 1_000_000 + 1 days);
    }

    function test_anAccountThatNeverClaimedCanClaimNow() public view {
        assertEq(faucet.nextClaim(person), block.timestamp);
    }

    function test_saysWhenItIsOutOfCash_andDoesNotUseUpTheDay() public {
        CashFaucet empty = new CashFaucet(ICash(address(usdc)), AMOUNT);

        vm.prank(person);
        vm.expectRevert(CashFaucet.OutOfCash.selector);
        empty.claim();
        assertEq(empty.lastClaim(person), 0);

        usdc.mint(address(empty), AMOUNT);
        vm.prank(person);
        empty.claim();
        assertEq(usdc.balanceOf(person), AMOUNT);
    }

    function test_theOwnerChangesTheAmount_nobodyElseDoes() public {
        faucet.setAmountPerClaim(5e6);
        assertEq(faucet.amountPerClaim(), 5e6);

        vm.prank(person);
        faucet.claim();
        assertEq(usdc.balanceOf(person), 5e6);

        vm.prank(person);
        vm.expectRevert(CashFaucet.OwnerOnly.selector);
        faucet.setAmountPerClaim(1);
    }

    function test_refusesToExistOnBaseOrEthereum() public {
        vm.chainId(8453);
        vm.expectRevert(CashFaucet.TestNetworksOnly.selector);
        new CashFaucet(ICash(address(usdc)), AMOUNT);

        vm.chainId(1);
        vm.expectRevert(CashFaucet.TestNetworksOnly.selector);
        new CashFaucet(ICash(address(usdc)), AMOUNT);
    }
}
