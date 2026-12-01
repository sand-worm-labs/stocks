// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";

import {IERC20Minimal} from "../../src/interfaces/IERC20Minimal.sol";
import {ISlipstreamRouter} from "../../src/interfaces/ISlipstreamRouter.sol";
import {StockBasket} from "../../src/testnet/market/StockBasket.sol";

/// @notice Deploys the contract the app trades through, against a market already deployed.
///   TEST_USDC_ADDRESS=0x... STOCK_ROUTER_ADDRESS=0x... forge script script/market/DeployStockBasket.s.sol --rpc-url base_sepolia --private-key $PRIVATE_KEY --broadcast
contract DeployStockBasket is Script {
    // The spacing every stock pool is made with (apps/market-maker, TICK_SPACING)
    int24 private constant TICK_SPACING = 10;

    function run() external {
        IERC20Minimal usdc = IERC20Minimal(vm.envAddress("TEST_USDC_ADDRESS"));
        ISlipstreamRouter router = ISlipstreamRouter(vm.envAddress("STOCK_ROUTER_ADDRESS"));

        vm.startBroadcast();
        StockBasket basket = new StockBasket(usdc, router, TICK_SPACING);
        vm.stopBroadcast();

        console.log("StockBasket:", address(basket));
    }
}
