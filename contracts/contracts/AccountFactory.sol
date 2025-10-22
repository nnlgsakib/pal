// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/utils/Create2.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "./SimpleAccount.sol";

/**
 * @title AccountFactory
 * @dev Factory contract for creating smart contract accounts
 * Compatible with ERC-4337 account abstraction
 */
contract AccountFactory is Ownable {
    
    // Events
    event AccountCreated(
        address indexed account,
        address indexed owner,
        uint256 salt
    );

    // Storage
    mapping(address => bool) public isAccount;
    address[] public accounts;
    address public entryPoint;

    constructor(address _entryPoint) Ownable(msg.sender) {
        require(_entryPoint != address(0), "Invalid EntryPoint");
        entryPoint = _entryPoint;
    }

    /**
     * @dev Create a new account
     * @param owner The owner of the account
     * @param salt Salt for address generation
     * @return account The address of the created account
     */
    function createAccount(address owner, uint256 salt) 
        external 
        returns (address account) 
    {
        require(owner != address(0), "Invalid owner");
        
        bytes32 fullSalt = keccak256(abi.encodePacked(owner, salt));
        
        // Check if account already exists
        account = getAddress(owner, salt);
        if (account.code.length > 0) {
            return account;
        }

        // Deploy new account
        account = Create2.deploy(
            0,
            fullSalt,
            abi.encodePacked(
                type(SimpleAccount).creationCode,
                abi.encode(address(this), owner)
            )
        );

        // Initialize the account with EntryPoint
        SimpleAccount(payable(account)).initialize(entryPoint);

        // Register account
        isAccount[account] = true;
        accounts.push(account);

        emit AccountCreated(account, owner, salt);
        return account;
    }

    /**
     * @dev Get the deterministic address for an account
     * @param owner The owner of the account
     * @param salt Salt for address generation
     * @return The computed address
     */
    function getAddress(address owner, uint256 salt) 
        public 
        view 
        returns (address) 
    {
        bytes32 fullSalt = keccak256(abi.encodePacked(owner, salt));
        
        return Create2.computeAddress(
            fullSalt,
            keccak256(abi.encodePacked(
                type(SimpleAccount).creationCode,
                abi.encode(address(this), owner)
            ))
        );
    }

    /**
     * @dev Get total number of created accounts
     */
    function getAccountCount() external view returns (uint256) {
        return accounts.length;
    }

    /**
     * @dev Get account at index
     */
    function getAccountAt(uint256 index) external view returns (address) {
        require(index < accounts.length, "Index out of bounds");
        return accounts[index];
    }

    /**
     * @dev Check if address is a created account
     */
    function isCreatedAccount(address account) external view returns (bool) {
        return isAccount[account];
    }
}