// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.20;

import {ISystemContract, LogRecord} from "./Omni.sol";

/// @notice A vault's rules, run by the Reactive Network instead of by anyone's server. Deployed on the Reactive Network by the vault's owner, who
/// then names it on the vault (`StrategyVault.setReactive`). On a swap in one of the vault's pools (a price moved), on a deposit into the vault, and
/// on the network's clock (a schedule's day, a sell date, a held-long-enough), it asks for one callback: `onReactiveCallback`. The app's signals
/// (the rules that need price history) also come in here, from one `sender`, and go on to the vault as `onReactiveSignal`.
/// @dev Omni API. It decides nothing: the vault works out what is due, so a callback that is early, late or repeated does only what the rules
/// allow. Each reaction is paid from this contract's balance and each callback from the vault's, so `pause` stops what events and the clock cost.
/// It does not stop signals: `setSender(0)` does.
contract VaultReactive {
    ISystemContract private constant SYSTEM = ISystemContract(0x8888888888888888888888888888888888888888);
    address private constant CRON = 0x0000000000000000000000000000000000fffFfF;
    uint256 private constant IGNORE = 0xa65f96fc951c35ead38878e0f0b7a3c744a6f5ccc1476b313353ce31712313ad;
    uint256 private constant SWAP_TOPIC =
        uint256(keccak256("Swap(address,address,int256,int256,uint160,uint128,int24)"));
    uint256 private constant DEPOSITED_TOPIC = uint256(keccak256("Deposited(uint256)"));
    // A six-stock vault needs about 5.2M to buy all six on real pools, and the callback proxy keeps some of the limit for itself
    uint64 private constant CALLBACK_GAS_LIMIT = 8_000_000;

    address public immutable owner;
    uint256 public immutable chainId;
    address public immutable vault;
    /// @notice The network's clock to listen to (`Cron100`, `Cron1000` ...); 0 for events only
    uint256 public immutable cronTopic;
    address[] private pools;
    /// @notice The only address, on the Reactive Network, whose signals are passed on to the vault; zero passes none
    address public sender;

    event SenderChanged(address indexed sender);

    error NotOwner();
    error NotTheSender();
    error NotTheSystem();
    error PaymentFailed();

    /// @param pools_ The pools whose swaps wake it. Leave them out to be woken only by the clock and by deposits: every swap is paid for.
    /// @param sender_ The app's signal key, or zero when the strategy has no rule that needs a signal
    constructor(uint256 chainId_, address vault_, address[] memory pools_, uint256 cronTopic_, address sender_)
        payable {
        owner = msg.sender;
        chainId = chainId_;
        vault = vault_;
        cronTopic = cronTopic_;
        pools = pools_;
        sender = sender_;
        _listen(true);
    }

    receive() external payable {}

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlySystem() {
        if (msg.sender != address(SYSTEM)) revert NotTheSystem();
        _;
    }

    function react(LogRecord calldata) external onlySystem {
        // The first argument is replaced with this contract's address on the way, which is what the vault checks
        _requestCallback(abi.encodeWithSignature("onReactiveCallback(address)", address(0)));
    }

    /// @notice Passes a signal on to the vault. `code` says what is asked and `value` is 1 for yes, 0 for no: see the vault's `VaultExtras`.
    /// @dev The vault refuses a code or value it does not know, and an answer older than the one it holds
    function sendSignal(address stock, uint8 code, int256 value, uint64 asOf) external {
        if (msg.sender != sender) revert NotTheSender();
        bytes memory payload = abi.encodeWithSignature(
            "onReactiveSignal(address,address,uint8,int256,uint64)", address(0), stock, code, value, asOf
        );
        _requestCallback(payload);
    }

    function setSender(address sender_) external onlyOwner {
        sender = sender_;
        emit SenderChanged(sender_);
    }

    function _requestCallback(bytes memory payload) private {
        SYSTEM.requestCallbackV_1_0(
            ISystemContract.CallbackConfiguration_V_1_0({
                chainId: chainId, recipient: vault, gasLimit: CALLBACK_GAS_LIMIT, payload: payload
            })
        );
    }

    /// @notice Stops reacting, and paying for it
    function pause() external onlyOwner {
        _listen(false);
    }

    /// @notice Starts again. What is owed to the network is paid first: a contract in debt receives nothing.
    function resume() external payable onlyOwner {
        _pay(SYSTEM.debt(address(this)));
        _listen(true);
    }

    function withdraw(uint256 amount) external onlyOwner {
        (bool isSent,) = owner.call{value: amount}("");
        if (!isSent) revert PaymentFailed();
    }

    /// @notice The network asking to be paid for reactions
    function pay(uint256 amount) external onlySystem {
        _pay(amount);
    }

    function _pay(uint256 amount) private {
        if (amount == 0) return;
        (bool isSent,) = address(SYSTEM).call{value: amount}("");
        if (!isSent) revert PaymentFailed();
    }

    function _listen(bool isOn) private {
        if (cronTopic != 0) _set(isOn, block.chainid, CRON, cronTopic);
        _set(isOn, chainId, vault, DEPOSITED_TOPIC);
        for (uint256 i = 0; i < pools.length; i++) {
            _set(isOn, chainId, pools[i], SWAP_TOPIC);
        }
    }

    /// @dev Subscribing and unsubscribing take the same arguments: one that differs does nothing
    function _set(bool isOn, uint256 chain, address from, uint256 topic) private {
        if (isOn) SYSTEM.subscribe(chain, from, topic, IGNORE, IGNORE, IGNORE);
        else SYSTEM.unsubscribe(chain, from, topic, IGNORE, IGNORE, IGNORE);
    }
}
