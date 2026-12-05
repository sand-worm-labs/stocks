// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

/// @notice Makes private vaults and funds, and says that it has: what lets an indexer find every one of them, and trust that each is the real contract.
/// @dev A vault is too big to be carried inside this contract, so whoever asks sends its creation code, and only the code approved when this was made is
/// run. The first thing every constructor takes is who it is for, which must be the one asking, so nobody can make one in another's name.
contract VaultMaker {
    bytes32 public immutable vaultCodeHash;
    bytes32 public immutable fundCodeHash;

    /// @param details What the app says about it: its name and the rules it was made with. Only announced, and written by whoever asked.
    event VaultMade(address indexed owner, address indexed vault, string details);
    event FundMade(address indexed manager, address indexed fund, address vault, string details);

    error NotTheApprovedCode();
    error NotForYou();

    constructor(bytes32 vaultCodeHash_, bytes32 fundCodeHash_) {
        vaultCodeHash = vaultCodeHash_;
        fundCodeHash = fundCodeHash_;
    }

    function makeVault(bytes calldata code, bytes calldata args, string calldata details) external returns (address made) {
        made = _make(vaultCodeHash, code, args);
        emit VaultMade(msg.sender, made, details);
    }

    function makeFund(bytes calldata code, bytes calldata args, string calldata details) external returns (address made) {
        made = _make(fundCodeHash, code, args);
        emit FundMade(msg.sender, made, IMadeFund(made).vault(), details);
    }

    function _make(bytes32 approved, bytes calldata code, bytes calldata args) private returns (address made) {
        if (keccak256(code) != approved) revert NotTheApprovedCode();
        if (args.length < 32 || abi.decode(args[:32], (address)) != msg.sender) revert NotForYou();

        bytes memory creation = bytes.concat(code, args);
        assembly ("memory-safe") {
            made := create(0, add(creation, 32), mload(creation))
            // What the constructor refused with is passed on, so the person is told why
            if iszero(made) {
                let free := mload(0x40)
                returndatacopy(free, 0, returndatasize())
                revert(free, returndatasize())
            }
        }
    }
}

interface IMadeFund {
    function vault() external view returns (address);
}
