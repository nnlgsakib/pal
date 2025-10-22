// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./IUserOperation.sol";

/**
 * @title Paymaster
 * @dev Contract that sponsors gas fees for UserOperations
 * Compatible with ERC-4337 paymaster interface
 */
contract Paymaster is Ownable, ReentrancyGuard {
    
    // Events
    event Deposited(address indexed account, uint256 amount);
    event Withdrawn(address indexed account, uint256 amount);
    event UserOperationSponsored(
        bytes32 indexed userOpHash,
        address indexed sender,
        uint256 actualGasCost
    );

    // Storage
    address public immutable entryPoint;
    mapping(address => uint256) public deposits;
    mapping(address => bool) public allowedSenders;
    
    // Configuration
    uint256 public maxCostPerUserOp = 0.01 ether;
    bool public paused = false;

    // Modifiers
    modifier onlyEntryPoint() {
        require(msg.sender == entryPoint, "Not from EntryPoint");
        _;
    }

    modifier whenNotPaused() {
        require(!paused, "Paymaster is paused");
        _;
    }

    /**
     * @dev Constructor
     * @param _entryPoint The EntryPoint contract address
     */
    constructor(address _entryPoint) Ownable(msg.sender) {
        require(_entryPoint != address(0), "Invalid EntryPoint");
        entryPoint = _entryPoint;
    }

    /**
     * @dev Validate paymaster user operation
     * Called by EntryPoint during validation phase
     */
    function validatePaymasterUserOp(
        IUserOperation.UserOperation calldata userOp,
        bytes32 userOpHash,
        uint256 maxCost
    ) external onlyEntryPoint whenNotPaused returns (bytes memory context, uint256 validationData) {
        
        // Check if sender is allowed (if whitelist is enabled)
        if (!_isAllowedSender(userOp.sender)) {
            return ("", 1); // Validation failed
        }

        // Check if we have enough deposit to cover the cost
        if (deposits[address(this)] < maxCost) {
            return ("", 1); // Validation failed
        }

        // Check cost limits
        if (maxCost > maxCostPerUserOp) {
            return ("", 1); // Validation failed
        }

        // Reserve funds for this operation
        deposits[address(this)] -= maxCost;

        // Return context for post-op
        context = abi.encode(userOpHash, userOp.sender, maxCost);
        validationData = 0; // Success
    }

    /**
     * @dev Post-operation hook
     * Called by EntryPoint after operation execution
     */
    function postOp(
        PostOpMode mode,
        bytes calldata context,
        uint256 actualGasCost
    ) external onlyEntryPoint {
        
        (bytes32 userOpHash, address sender, uint256 maxCost) = 
            abi.decode(context, (bytes32, address, uint256));

        if (mode == PostOpMode.opSucceeded || mode == PostOpMode.opReverted) {
            // Refund unused gas
            uint256 refund = maxCost - actualGasCost;
            if (refund > 0) {
                deposits[address(this)] += refund;
            }

            emit UserOperationSponsored(userOpHash, sender, actualGasCost);
        } else {
            // Operation failed during validation, refund all
            deposits[address(this)] += maxCost;
        }
    }

    /**
     * @dev Deposit funds to sponsor operations
     */
    function deposit() external payable {
        deposits[address(this)] += msg.value;
        emit Deposited(address(this), msg.value);
    }

    /**
     * @dev Deposit funds for a specific account
     */
    function depositFor(address account) external payable {
        deposits[account] += msg.value;
        emit Deposited(account, msg.value);
    }

    /**
     * @dev Withdraw deposited funds
     */
    function withdrawTo(address payable withdrawAddress, uint256 amount) 
        external 
        onlyOwner 
        nonReentrant 
    {
        require(deposits[address(this)] >= amount, "Insufficient deposit");
        deposits[address(this)] -= amount;
        withdrawAddress.transfer(amount);
        emit Withdrawn(address(this), amount);
    }

    /**
     * @dev Add stake to EntryPoint (required for paymaster)
     */
    function addStake(uint32 unstakeDelaySec) external payable onlyOwner {
        IEntryPoint(entryPoint).addStake{value: msg.value}(unstakeDelaySec);
    }

    /**
     * @dev Unlock stake from EntryPoint
     */
    function unlockStake() external onlyOwner {
        IEntryPoint(entryPoint).unlockStake();
    }

    /**
     * @dev Withdraw stake from EntryPoint
     */
    function withdrawStake(address payable withdrawAddress) external onlyOwner {
        IEntryPoint(entryPoint).withdrawStake(withdrawAddress);
    }

    /**
     * @dev Set allowed sender (whitelist functionality)
     */
    function setAllowedSender(address sender, bool allowed) external onlyOwner {
        allowedSenders[sender] = allowed;
    }

    /**
     * @dev Set maximum cost per user operation
     */
    function setMaxCostPerUserOp(uint256 _maxCost) external onlyOwner {
        maxCostPerUserOp = _maxCost;
    }

    /**
     * @dev Pause/unpause the paymaster
     */
    function setPaused(bool _paused) external onlyOwner {
        paused = _paused;
    }

    /**
     * @dev Check if sender is allowed
     */
    function _isAllowedSender(address sender) internal view returns (bool) {
        // If no specific allowlist is set, allow all
        return allowedSenders[sender] || !_hasAllowlist();
    }

    /**
     * @dev Check if allowlist is configured
     */
    function _hasAllowlist() internal view returns (bool) {
        // Simple check - in practice you might want a more sophisticated approach
        return false; // For now, allow all senders
    }

    /**
     * @dev Get deposit balance
     */
    function getDeposit() external view returns (uint256) {
        return deposits[address(this)];
    }

    /**
     * @dev Get deposit balance for account
     */
    function getDepositFor(address account) external view returns (uint256) {
        return deposits[account];
    }

    /**
     * @dev Receive ETH deposits
     */
    receive() external payable {
        deposits[address(this)] += msg.value;
        emit Deposited(address(this), msg.value);
    }
}

// Post-operation modes
enum PostOpMode {
    opSucceeded,
    opReverted,
    postOpReverted
}

// Minimal EntryPoint interface for staking
interface IEntryPoint {
    function addStake(uint32 unstakeDelaySec) external payable;
    function unlockStake() external;
    function withdrawStake(address payable withdrawAddress) external;
}