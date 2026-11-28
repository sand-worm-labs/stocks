// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";

import {StockPoolFactory} from "../../src/testnet/market/StockPoolFactory.sol";
import {StockRouter} from "../../src/testnet/market/StockRouter.sol";

/// @notice Deploys what a test network needs to trade stocks in pools of its own: the factory that makes the pools and the router that swaps in them.
/// The pools are made, and funded, by the market maker's `pnpm market-create`, with the account that deploys this: it owns the factory.
///   forge script script/market/DeployStockMarket.s.sol --rpc-url base_sepolia --private-key $PRIVATE_KEY --broadcast
contract DeployStockMarket is Script {
    function run() external {
        vm.startBroadcast();
        StockPoolFactory factory = new StockPoolFactory();
        StockRouter router = new StockRouter(factory);
        factory.setRouter(address(router));
        vm.stopBroadcast();

        console.log("StockPoolFactory:", address(factory));
        console.log("StockRouter:", address(router));
    }
}
