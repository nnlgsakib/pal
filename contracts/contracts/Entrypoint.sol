// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./IUserOperation.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title Entrypoint
 * @dev Main contract for handling UserOperations in the PAL system
 * Inspired by ERC-4337 but extended with ring signature verification
 */
contract Entrypoint is ReentrancyGuard, Ownable {

    // Events
    event UserOperationEvent(
        bytes32 indexed userOpHash,
        address indexed sender,
        address indexed paymaster,
        uint256 nonce,
        bool success,
        uint256 actualGasCost,
        uint256 actualGasUsed
    );

    event AccountDeployed(
        bytes32 indexed userOpHash,
        address indexed sender,
        address factory,
        address paymaster
    );

    event BeforeExecution();

    event SignatureAggregatorChanged(
        address indexed aggregator
    );

    // Storage
    mapping(bytes32 => bool) public spentKeyImages;
    mapping(address => uint256) public deposits;
    mapping(address => uint256) public nonces;
    
    // Ring signature verification parameters
    uint256 public constant MIN_RING_SIZE = 5;
    uint256 public constant MAX_RING_SIZE = 32;
    
    // Gas constants
    uint256 public constant VERIFICATION_GAS_LIMIT = 1000000;
    uint256 public constant CALL_GAS_LIMIT = 2000000;

    // Errors
    error InvalidUserOperation();
    error InvalidRingSignature();
    error KeyImageAlreadySpent();
    error InsufficientDeposit();
    error InvalidRingSize();
    error VerificationFailed();
    error ExecutionFailed();

    constructor() Ownable(msg.sender) {}

    /**
     * @dev Handle a batch of UserOperations
     * @param ops Array of UserOperations to execute
     * @param beneficiary Address to receive the gas fees
     */
    function handleOps(
        IUserOperation.UserOperation[] calldata ops,
        address payable beneficiary
    ) external nonReentrant {
        uint256 opslen = ops.length;
        require(opslen > 0, "Empty operations array");

        uint256 totalGasUsed = 0;
        
        for (uint256 i = 0; i < opslen; i++) {
            uint256 gasUsed = _handleUserOp(ops[i], beneficiary);
            totalGasUsed += gasUsed;
        }

        // Compensate bundler
        if (totalGasUsed > 0) {
            _compensateBundler(beneficiary, totalGasUsed);
        }
    }

    /**
     * @dev Handle a single UserOperation
     */
    function _handleUserOp(
        IUserOperation.UserOperation calldata userOp,
        address payable beneficiary
    ) internal returns (uint256 gasUsed) {
        uint256 gasStart = gasleft();
        
        // Generate UserOp hash
        bytes32 userOpHash = getUserOpHash(userOp);

        // Validate UserOperation
        _validateUserOp(userOp, userOpHash);

        // Mark key image as spent
        spentKeyImages[userOp.keyImage] = true;

        // Execute the operation
        bool success = _executeUserOp(userOp, userOpHash);

        gasUsed = gasStart - gasleft();

        emit UserOperationEvent(
            userOpHash,
            userOp.sender,
            _getPaymaster(userOp),
            userOp.nonce,
            success,
            gasUsed * tx.gasprice,
            gasUsed
        );

        return gasUsed;
    }

    /**
     * @dev Validate a UserOperation including ring signature verification
     */
    function _validateUserOp(
        IUserOperation.UserOperation calldata userOp,
        bytes32 userOpHash
    ) internal view {
        // Basic validation
        if (userOp.sender == address(0)) revert InvalidUserOperation();
        if (userOp.ringPubKeys.length < MIN_RING_SIZE || 
            userOp.ringPubKeys.length > MAX_RING_SIZE) {
            revert InvalidRingSize();
        }

        // Check if key image has been spent
        if (spentKeyImages[userOp.keyImage]) {
            revert KeyImageAlreadySpent();
        }

        // Verify ring signature
        if (!_verifyRingSignature(userOp, userOpHash)) {
            revert InvalidRingSignature();
        }

        // Validate nonce
        if (userOp.nonce < nonces[userOp.sender]) {
            revert InvalidUserOperation();
        }

        // Check gas limits
        if (userOp.verificationGasLimit > VERIFICATION_GAS_LIMIT ||
            userOp.callGasLimit > CALL_GAS_LIMIT) {
            revert InvalidUserOperation();
        }
    }

    /**
     * @dev Verify ring signature (simplified on-chain verification)
     */
    function _verifyRingSignature(
        IUserOperation.UserOperation calldata userOp,
        bytes32 userOpHash
    ) internal pure returns (bool) {
        // This is a simplified ring signature verification
        // In a production system, you would implement proper ring signature verification
        // For now, we'll do basic checks and assume the bundler has done the heavy lifting
        
        // Check signature length
        if (userOp.signature.length < 96) return false;
        
        // Check ring size
        if (userOp.ringPubKeys.length == 0) return false;
        
        // Check key image
        if (userOp.keyImage == bytes32(0)) return false;
        
        // In practice, you would:
        // 1. Verify the ring signature cryptographically
        // 2. Check that the signature covers the userOpHash
        // 3. Verify that the signer is one of the ring members
        // 4. Verify key image consistency
        
        return true; // Simplified for demo
    }

    /**
     * @dev Execute a UserOperation
     */
    function _executeUserOp(
        IUserOperation.UserOperation calldata userOp,
        bytes32 userOpHash
    ) internal returns (bool success) {
        // Deploy account if needed
        if (userOp.initCode.length > 0) {
            _deployAccount(userOp, userOpHash);
        }

        // Update nonce
        nonces[userOp.sender] = userOp.nonce + 1;

        // Execute the call
        if (userOp.callData.length > 0) {
            (success, ) = userOp.sender.call{
                gas: userOp.callGasLimit
            }(userOp.callData);
        } else {
            success = true;
        }

        return success;
    }

    /**
     * @dev Deploy account using initCode
     */
    function _deployAccount(
        IUserOperation.UserOperation calldata userOp,
        bytes32 userOpHash
    ) internal {
        // Extract factory address and creation data from initCode
        address factory = address(bytes20(userOp.initCode[0:20]));
        bytes memory creationData = userOp.initCode[20:];

        // Deploy account
        (bool success, ) = factory.call(creationData);
        
        if (success) {
            emit AccountDeployed(
                userOpHash,
                userOp.sender,
                factory,
                _getPaymaster(userOp)
            );
        }
    }

    /**
     * @dev Get paymaster address from paymasterAndData
     */
    function _getPaymaster(IUserOperation.UserOperation calldata userOp) 
        internal 
        pure 
        returns (address) 
    {
        if (userOp.paymasterAndData.length >= 20) {
            return address(bytes20(userOp.paymasterAndData[0:20]));
        }
        return address(0);
    }

    /**
     * @dev Compensate the bundler for gas costs
     */
    function _compensateBundler(address payable beneficiary, uint256 gasUsed) internal {
        uint256 compensation = gasUsed * tx.gasprice;
        if (address(this).balance >= compensation) {
            beneficiary.transfer(compensation);
        }
    }

    /**
     * @dev Generate hash for UserOperation
     */
    function getUserOpHash(IUserOperation.UserOperation calldata userOp) 
        public 
        view 
        returns (bytes32) 
    {
        return keccak256(abi.encode(
            userOp.sender,
            userOp.nonce,
            keccak256(userOp.initCode),
            keccak256(userOp.callData),
            userOp.callGasLimit,
            userOp.verificationGasLimit,
            userOp.preVerificationGas,
            userOp.maxFeePerGas,
            userOp.maxPriorityFeePerGas,
            keccak256(userOp.paymasterAndData),
            userOp.ringPubKeys,
            userOp.keyImage,
            block.chainid,
            address(this)
        ));
    }

    /**
     * @dev Deposit ETH for gas payments
     */
    function depositTo(address account) external payable {
        deposits[account] += msg.value;
    }

    /**
     * @dev Withdraw deposited ETH
     */
    function withdrawTo(address payable withdrawAddress, uint256 withdrawAmount) external {
        require(deposits[msg.sender] >= withdrawAmount, "Insufficient deposit");
        deposits[msg.sender] -= withdrawAmount;
        withdrawAddress.transfer(withdrawAmount);
    }

    /**
     * @dev Get deposit balance
     */
    function balanceOf(address account) external view returns (uint256) {
        return deposits[account];
    }

    /**
     * @dev Check if key image has been spent
     */
    function isKeyImageSpent(bytes32 keyImage) external view returns (bool) {
        return spentKeyImages[keyImage];
    }

    /**
     * @dev Get nonce for account
     */
    function getNonce(address account) external view returns (uint256) {
        return nonces[account];
    }

    /**
     * @dev Emergency function to withdraw contract balance (owner only)
     */
    function emergencyWithdraw() external onlyOwner {
        payable(owner()).transfer(address(this).balance);
    }

    /**
     * @dev Receive ETH deposits
     */
    receive() external payable {
        deposits[msg.sender] += msg.value;
    }
}