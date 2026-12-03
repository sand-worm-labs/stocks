// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";

import {FundRegistry} from "../src/fund/FundRegistry.sol";
import {MockToken} from "./mocks/MockToken.sol";

contract FundRegistryTest is Test {
    FundRegistry private funds;
    address private target;
    address private alice = makeAddr("alice");
    address private bob = makeAddr("bob");

    function setUp() public {
        funds = new FundRegistry();
        // Stands for a basket or a strategy fund: the registry only asks that something is there
        target = address(new MockToken(6));
    }

    function _publish(address publisher, bytes32 contentHash) private {
        vm.prank(publisher);
        funds.publish(target, contentHash, "ipfs://research");
    }

    function test_anyoneCanMakeAnythingAFund_eachTheirOwn() public {
        _publish(alice, "a");

        assertTrue(funds.isFund(alice, target));
        assertFalse(funds.isFund(bob, target));

        _publish(bob, "b");
        assertEq(funds.researchAt(alice, target, 1).contentHash, bytes32("a"));
        assertEq(funds.researchAt(bob, target, 1).contentHash, bytes32("b"));
    }

    function test_everyVersionIsKept() public {
        _publish(alice, "first");
        _publish(alice, "second");

        assertEq(funds.versionCount(alice, target), 2);
        assertEq(funds.researchAt(alice, target, 1).contentHash, bytes32("first"));
        assertEq(funds.researchAt(alice, target, 2).contentHash, bytes32("second"));
    }

    function test_refusesAnAddressWithNothingAtIt() public {
        vm.expectRevert(abi.encodeWithSelector(FundRegistry.NothingThere.selector, bob));
        funds.publish(bob, "a", "ipfs://research");
    }

    function test_refusesEmptyResearchAndAVersionThatIsNotThere() public {
        vm.expectRevert(FundRegistry.NoResearch.selector);
        funds.publish(target, bytes32(0), "ipfs://research");

        vm.expectRevert(FundRegistry.NoResearch.selector);
        funds.publish(target, "a", "");

        vm.expectRevert(FundRegistry.NoResearch.selector);
        funds.researchAt(alice, target, 1);
    }
}
