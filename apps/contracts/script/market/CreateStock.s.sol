// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";

import {StockFaucet} from "../../src/testnet/market/StockFaucet.sol";
import {TestStock} from "../../src/testnet/market/TestStock.sol";

/// @notice Makes one test stock in a faucet. With a name and a symbol of your choosing, or at random when they are left out:
///   FAUCET=0x... STOCK_NAME="Test Acme Foods" STOCK_SYMBOL=tACMEc forge script script/market/CreateStock.s.sol --rpc-url base_sepolia --private-key $PRIVATE_KEY --broadcast
///   FAUCET=0x... forge script script/market/CreateStock.s.sol --rpc-url base_sepolia --private-key $PRIVATE_KEY --broadcast
/// With a SALT from tools/mine-vanity.sh the token lands at the address that tool found (name and symbol required).
contract CreateStock is Script {
    function run() external {
        StockFaucet faucet = StockFaucet(vm.envAddress("FAUCET"));
        string memory name = vm.envOr("STOCK_NAME", string(""));
        string memory symbol = vm.envOr("STOCK_SYMBOL", string(""));

        bytes32 salt = vm.envOr("SALT", bytes32(0));

        vm.startBroadcast();
        TestStock token = salt != bytes32(0) ? faucet.createStockAt(name, symbol, salt) : _make(faucet, name, symbol);
        vm.stopBroadcast();

        console.log(token.name(), token.symbol(), address(token));
    }

    function _make(StockFaucet faucet, string memory name, string memory symbol) private returns (TestStock) {
        return bytes(name).length != 0 && bytes(symbol).length != 0
            ? faucet.createStock(name, symbol)
            : faucet.createRandomStock();
    }
}
