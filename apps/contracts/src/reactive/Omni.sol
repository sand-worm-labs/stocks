// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

/// @dev The parts of Reactive Network's Omni interfaces this suite uses, as in Reactive-Network/reactive-lib-omni@3ade0dc. Kept here because
/// that library asks for a newer compiler than the chains the vaults are on are known to need.
interface ISystemContract {
    struct CallbackConfiguration_V_1_0 {
        uint256 chainId;
        address recipient;
        uint64 gasLimit;
        bytes payload;
    }

    function requestCallbackV_1_0(CallbackConfiguration_V_1_0 memory config) external;

    function subscribe(
        uint256 chainId,
        address contractAddress,
        uint256 topic0,
        uint256 topic1,
        uint256 topic2,
        uint256 topic3
    ) external;

    function unsubscribe(
        uint256 chainId,
        address contractAddress,
        uint256 topic0,
        uint256 topic1,
        uint256 topic2,
        uint256 topic3
    ) external;

    function debt(address contractAddress) external view returns (uint256);
}

struct LogRecord {
    uint256 chainId;
    address contractAddress;
    uint256 topic0;
    uint256 topic1;
    uint256 topic2;
    uint256 topic3;
    bytes data;
    uint256 blockNumber;
    uint256 opCode;
    uint256 blockHash;
    uint256 txHash;
    uint256 logIndex;
}
