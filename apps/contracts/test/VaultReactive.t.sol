// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";

import {ISystemContract, LogRecord} from "../src/reactive/Omni.sol";
import {VaultReactive} from "../src/reactive/VaultReactive.sol";
import {StrategyVault} from "../src/vault/StrategyVault.sol";
import {VaultExtras} from "../src/vault/VaultExtras.sol";
import {VaultFixture} from "./StrategyVault.t.sol";

contract VaultReactiveTest is Test {
    address internal constant SYSTEM = 0x8888888888888888888888888888888888888888;
    address internal vault = makeAddr("vault");
    address internal pool = makeAddr("pool");
    address internal signaller = makeAddr("signaller");

    function setUp() public {
        // A stand-in with code that accepts anything, so the calls to it can be checked
        vm.etch(SYSTEM, hex"00");
    }

    function _made(uint256 cron) internal returns (VaultReactive) {
        address[] memory pools = new address[](1);
        pools[0] = pool;
        return new VaultReactive(84532, vault, pools, cron, signaller);
    }

    function test_listensToTheClock_theVaultsDeposits_andItsPools() public {
        vm.expectCall(SYSTEM, abi.encodeWithSelector(ISystemContract.subscribe.selector), 3);
        _made(1);
    }

    function test_withNoClockItListensToEventsOnly() public {
        vm.expectCall(SYSTEM, abi.encodeWithSelector(ISystemContract.subscribe.selector), 2);
        _made(0);
    }

    function test_asksForOneCallbackToTheVault() public {
        VaultReactive made = _made(1);
        bytes memory payload = abi.encodeWithSignature("onReactiveCallback(address)", address(0));
        vm.expectCall(
            SYSTEM,
            abi.encodeCall(
                ISystemContract.requestCallbackV_1_0,
                (ISystemContract.CallbackConfiguration_V_1_0(84532, vault, 8_000_000, payload))
            )
        );
        LogRecord memory log;
        vm.prank(SYSTEM);
        made.react(log);
    }

    function test_passesASignalOnToTheVault() public {
        VaultReactive made = _made(0);
        bytes memory payload = abi.encodeWithSignature(
            "onReactiveSignal(address,address,uint8,int256,uint64)", address(0), pool, uint8(2), int256(1), uint64(77)
        );
        vm.expectCall(
            SYSTEM,
            abi.encodeCall(
                ISystemContract.requestCallbackV_1_0,
                (ISystemContract.CallbackConfiguration_V_1_0(84532, vault, 8_000_000, payload))
            )
        );
        vm.prank(signaller);
        made.sendSignal(pool, 2, 1, 77);
    }

    function test_onlyItsSenderSignals_andTheOwnerCanTurnSignalsOff() public {
        VaultReactive made = _made(0);
        vm.expectRevert(VaultReactive.NotTheSender.selector);
        made.sendSignal(pool, 2, 1, 77);

        vm.prank(signaller);
        vm.expectRevert(VaultReactive.NotOwner.selector);
        made.setSender(signaller);

        made.setSender(address(0));
        vm.prank(signaller);
        vm.expectRevert(VaultReactive.NotTheSender.selector);
        made.sendSignal(pool, 2, 1, 77);
    }

    function test_onlyTheSystemMakesItReact_andOnlyTheOwnerPausesIt() public {
        VaultReactive made = _made(1);
        LogRecord memory log;
        vm.expectRevert(VaultReactive.NotTheSystem.selector);
        made.react(log);

        vm.prank(vault);
        vm.expectRevert(VaultReactive.NotOwner.selector);
        made.pause();

        vm.expectCall(SYSTEM, abi.encodeWithSelector(ISystemContract.unsubscribe.selector), 3);
        made.pause();
    }
}

/// @dev A stand-in for the Network that keeps the callback it was asked for, to be delivered as the proxy would
contract KeepingSystem {
    ISystemContract.CallbackConfiguration_V_1_0 private asked;

    function requestCallbackV_1_0(ISystemContract.CallbackConfiguration_V_1_0 memory config) external {
        asked = config;
    }

    function subscribe(uint256, address, uint256, uint256, uint256, uint256) external {}

    function last() external view returns (ISystemContract.CallbackConfiguration_V_1_0 memory) {
        return asked;
    }
}

/// @dev A signal all the way: from the sender, through the reactive contract's request, into a real vault
contract SignalToVaultTest is VaultFixture {
    address internal constant SYSTEM = 0x8888888888888888888888888888888888888888;
    address internal signaller = makeAddr("signaller");

    function test_aSignalSentToTheReactiveContractSellsInTheVault() public {
        vm.warp(1796673600);
        vm.etch(SYSTEM, address(new KeepingSystem()).code);

        VaultExtras.MoreRules memory more;
        more.sellsOnSignal = true;
        StrategyVault.StockSetup[] memory setups = new StrategyVault.StockSetup[](1);
        setups[0] = StrategyVault.StockSetup(address(nvda), address(nvdaPool), address(router), 10);
        StrategyVault.Rules memory rules = baseRules();
        rules.maxWeightBps = 10_000;
        StrategyVault made = new StrategyVault(address(this), callbackProxy, address(usdc), executor, rules, setups, more);
        VaultReactive reactive = new VaultReactive(84532, address(made), new address[](0), 0, signaller);
        made.setReactive(address(reactive));
        usdc.approve(address(made), type(uint256).max);
        made.deposit(100e6);
        made.invest();
        assertGt(nvda.balanceOf(address(made)), 0);

        uint8 sellDue = made.SELL_DUE();
        vm.prank(signaller);
        reactive.sendSignal(address(nvda), sellDue, 1, uint64(block.timestamp));
        _deliver(address(reactive));

        assertEq(nvda.balanceOf(address(made)), 0);
    }

    /// @dev The Network writes the reactive contract's address over the first argument, and the proxy makes the call
    function _deliver(address from) private {
        ISystemContract.CallbackConfiguration_V_1_0 memory config = KeepingSystem(SYSTEM).last();
        bytes memory payload = config.payload;
        assembly {
            // Past the length word and the 4 bytes of the selector
            mstore(add(payload, 36), from)
        }
        vm.prank(callbackProxy);
        (bool isDelivered,) = config.recipient.call{gas: config.gasLimit}(payload);
        assertTrue(isDelivered);
    }
}
