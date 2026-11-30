// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";

import {CashFaucet, ICash} from "../../src/testnet/market/CashFaucet.sol";
import {TestUSDC} from "../../src/testnet/market/TestUSDC.sol";

/// @notice Deploys the cash faucet to a test network and fills it with test USDC. The account that runs this must be the one that deployed the
/// TestUSDC, because only that account can mint it. Run it again with CASH_FAUCET_ADDRESS set to top an existing faucet up instead of making another.
///   TEST_USDC_ADDRESS=0x... forge script script/market/DeployCashFaucet.s.sol --rpc-url base_sepolia --private-key $PRIVATE_KEY --broadcast
contract DeployCashFaucet is Script {
    // 10,000 test USDC per claim, with USDC's 6 decimals
    uint256 private constant AMOUNT_PER_CLAIM = 10_000e6;
    // Enough for a thousand claims
    uint256 private constant FUNDING = 1_000 * AMOUNT_PER_CLAIM;

    function run() external {
        TestUSDC usdc = TestUSDC(vm.envAddress("TEST_USDC_ADDRESS"));
        address existing = vm.envOr("CASH_FAUCET_ADDRESS", address(0));

        vm.startBroadcast();
        address faucet =
            existing == address(0) ? address(new CashFaucet(ICash(address(usdc)), AMOUNT_PER_CLAIM)) : existing;
        usdc.mint(faucet, FUNDING);
        vm.stopBroadcast();

        console.log("CashFaucet:", faucet);
        console.log("Holds (test USDC, 6 decimals):", usdc.balanceOf(faucet));
    }
}
