// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title IUserOperation
 * @dev Interface defining the UserOperation structure for PAL system
 * Compatible with ERC-4337 but extended with ring signature fields
 */
interface IUserOperation {
    /**
     * @dev UserOperation struct - represents a user operation in the PAL system
     * This struct is compatible with ERC-4337 but extended with ring signature fields
     */
    struct UserOperation {
        // Standard ERC-4337 fields
        address sender;               // The account making the operation
        uint256 nonce;               // Anti-replay parameter
        bytes initCode;              // Code to deploy the account if needed
        bytes callData;              // Data to call on the account
        uint256 callGasLimit;        // Gas limit for the call
        uint256 verificationGasLimit; // Gas limit for verification
        uint256 preVerificationGas;   // Gas to pay the bundler
        uint256 maxFeePerGas;        // Maximum fee per gas
        uint256 maxPriorityFeePerGas; // Maximum priority fee per gas
        bytes paymasterAndData;      // Paymaster address and data
        bytes signature;             // Signature over the operation
        
        // PAL-specific ring signature fields
        address[] ringPubKeys;       // Array of decoy public keys
        bytes32 keyImage;           // Key image for linkability
    }
}

/**
 * @title IRingSignature
 * @dev Interface for ring signature verification
 */
interface IRingSignature {
    /**
     * @dev Verify a ring signature
     * @param signature The ring signature to verify
     * @param messageHash Hash of the message that was signed
     * @param ringPubKeys Array of public keys in the ring
     * @param keyImage Key image for linkability check
     * @return True if signature is valid
     */
    function verifyRingSignature(
        bytes calldata signature,
        bytes32 messageHash,
        address[] calldata ringPubKeys,
        bytes32 keyImage
    ) external view returns (bool);
    
    /**
     * @dev Check if a key image has been used before
     * @param keyImage The key image to check
     * @return True if key image has been used
     */
    function isKeyImageSpent(bytes32 keyImage) external view returns (bool);
}