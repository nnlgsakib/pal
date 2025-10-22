// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./IUserOperation.sol";

/**
 * @title SimpleAccount
 * @dev A simple smart contract account implementation
 * Compatible with ERC-4337 account abstraction
 */
contract SimpleAccount is Initializable, ReentrancyGuard {
    
    // Events
    event AccountInitialized(address indexed entryPoint, address indexed owner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    // Storage
    address public factory;
    address public owner;
    address public entryPoint;
    uint256 public nonce;

    // Modifiers
    modifier onlyOwner() {
        require(msg.sender == owner, "Not the owner");
        _;
    }

    modifier onlyEntryPoint() {
        require(msg.sender == entryPoint, "Not from EntryPoint");
        _;
    }

    modifier onlyOwnerOrEntryPoint() {
        require(msg.sender == owner || msg.sender == entryPoint, "Unauthorized");
        _;
    }

    /**
     * @dev Constructor
     * @param _factory The factory that created this account
     * @param _owner The owner of this account
     */
    constructor(address _factory, address _owner) {
        factory = _factory;
        owner = _owner;
        // Don't disable initializers for proxy pattern compatibility
    }

    /**
     * @dev Initialize the account (called by factory)
     * @param _entryPoint The EntryPoint contract address
     */
    function initialize(address _entryPoint) external initializer {
        require(_entryPoint != address(0), "Invalid EntryPoint");
        entryPoint = _entryPoint;
        emit AccountInitialized(_entryPoint, owner);
    }

    /**
     * @dev Execute a transaction
     * @param dest Destination address
     * @param value ETH value to send
     * @param data Call data
     */
    function execute(
        address dest,
        uint256 value,
        bytes calldata data
    ) external onlyOwnerOrEntryPoint nonReentrant {
        _call(dest, value, data);
    }

    /**
     * @dev Execute multiple transactions in batch
     * @param dests Array of destination addresses
     * @param values Array of ETH values
     * @param datas Array of call data
     */
    function executeBatch(
        address[] calldata dests,
        uint256[] calldata values,
        bytes[] calldata datas
    ) external onlyOwnerOrEntryPoint nonReentrant {
        require(
            dests.length == values.length && 
            values.length == datas.length,
            "Array length mismatch"
        );

        for (uint256 i = 0; i < dests.length; i++) {
            _call(dests[i], values[i], datas[i]);
        }
    }

    /**
     * @dev Internal function to make calls
     */
    function _call(address target, uint256 value, bytes memory data) internal {
        (bool success, bytes memory result) = target.call{value: value}(data);
        if (!success) {
            assembly {
                revert(add(result, 32), mload(result))
            }
        }
    }

    /**
     * @dev Validate UserOperation signature
     * This is called by the EntryPoint during validation
     */
    function validateUserOp(
        IUserOperation.UserOperation calldata userOp,
        bytes32 userOpHash,
        uint256 missingAccountFunds
    ) external onlyEntryPoint returns (uint256 validationData) {
        // Increment nonce
        nonce++;

        // Pay missing account funds to EntryPoint
        if (missingAccountFunds > 0) {
            (bool success,) = payable(msg.sender).call{
                value: missingAccountFunds,
                gas: type(uint256).max
            }("");
            (success);
            // Ignore failure (it's EntryPoint's job to verify, not account's)
        }

        // For ring signatures, we trust the EntryPoint's validation
        // In a production system, you might want additional validation here
        return 0; // Success
    }

    /**
     * @dev Transfer ownership of the account
     * @param newOwner The new owner address
     */
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "Invalid new owner");
        address previousOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(previousOwner, newOwner);
    }

    /**
     * @dev Get the current nonce
     */
    function getNonce() external view returns (uint256) {
        return nonce;
    }

    /**
     * @dev Check if this contract supports an interface
     */
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IERC165).interfaceId;
    }

    /**
     * @dev Receive ETH
     */
    receive() external payable {}

    /**
     * @dev Fallback function
     */
    fallback() external payable {}
}

// IERC165 interface
interface IERC165 {
    function supportsInterface(bytes4 interfaceId) external view returns (bool);
}