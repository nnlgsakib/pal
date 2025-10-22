const Entrypoint = artifacts.require("Entrypoint");
const AccountFactory = artifacts.require("AccountFactory");
const SimpleAccount = artifacts.require("SimpleAccount");
const Paymaster = artifacts.require("Paymaster");
const fs = require('fs');
const path = require('path');

contract("PAL Integration Tests", (accounts) => {
  let entrypoint;
  let accountFactory;
  let paymaster;
  let deploymentInfo;
  
  const owner = accounts[0];
  const user1 = accounts[1];
  const user2 = accounts[2];
  const bundler = accounts[3];

  before(async () => {
    // Load deployment information
    const deploymentPath = path.join(__dirname, '../deployments/development_deployment.json');
    deploymentInfo = JSON.parse(fs.readFileSync(deploymentPath, 'utf8'));
    
    // Get deployed contracts
    entrypoint = await Entrypoint.deployed();
    accountFactory = await AccountFactory.deployed();
    paymaster = await Paymaster.deployed();
    
    console.log("=== PAL Integration Test Setup ===");
    console.log("Network:", deploymentInfo.network);
    console.log("Deployer:", deploymentInfo.deployer);
    console.log("EntryPoint:", entrypoint.address);
    console.log("AccountFactory:", accountFactory.address);
    console.log("Paymaster:", paymaster.address);
    console.log("=====================================");
  });

  describe("End-to-End Account Creation Flow", () => {
    let userAccount;
    const salt = 12345;

    it("should create a deterministic account address", async () => {
      try {
        // Predict account address
        const predictedAddress = await accountFactory.getAddress(user1, salt);
        console.log("Predicted account address:", predictedAddress);
        
        // Create the account
        const tx = await accountFactory.createAccount(user1, salt, { from: user1 });
        const event = tx.logs.find(log => log.event === 'AccountCreated');
        
        assert(event, "AccountCreated event should be emitted");
        assert.equal(event.args.account, predictedAddress, "Created address should match prediction");
        
        userAccount = await SimpleAccount.at(event.args.account);
        console.log("Account created at:", userAccount.address);
        
        // Store userAccount in the test context for other tests
        this.userAccount = userAccount;
      } catch (error) {
        console.log("Account creation error:", error.message);
        throw error;
      }
    });

    it("should fund the created account", async () => {
      // Get userAccount from previous test
      if (!this.userAccount) {
        throw new Error("userAccount not available from previous test");
      }
      userAccount = this.userAccount;
      
      const fundAmount = web3.utils.toWei("5", "ether");
      
      // Fund the account
      await web3.eth.sendTransaction({
        from: owner,
        to: userAccount.address,
        value: fundAmount
      });
      
      const balance = await web3.eth.getBalance(userAccount.address);
      assert.equal(balance.toString(), fundAmount, "Account should be funded correctly");
      console.log("Account funded with:", web3.utils.fromWei(balance, "ether"), "ETH");
    });

    it("should verify account ownership and factory", async () => {
      // Get userAccount from previous test
      if (!this.userAccount) {
        throw new Error("userAccount not available from previous test");
      }
      userAccount = this.userAccount;
      
      const accountOwner = await userAccount.owner();
      const accountFactoryAddress = await userAccount.factory();
      const accountEntryPoint = await userAccount.entryPoint();
      
      assert.equal(accountOwner, user1, "Account owner should be user1");
      assert.equal(accountFactoryAddress, accountFactory.address, "Factory should be correct");
      assert.equal(accountEntryPoint, entrypoint.address, "EntryPoint should be correct");
      
      console.log("Account owner:", accountOwner);
      console.log("Account factory:", accountFactoryAddress);
      console.log("Account entryPoint:", accountEntryPoint);
    });
  });

  describe("Paymaster Integration", () => {
    it("should setup paymaster with sufficient funds", async () => {
      const depositAmount = web3.utils.toWei("10", "ether");
      
      // Deposit to paymaster
      await paymaster.deposit({ from: owner, value: depositAmount });
      
      const balance = await paymaster.getDeposit();
      console.log("Paymaster balance:", web3.utils.fromWei(balance, "ether"), "ETH");
      
      // Verify minimum balance for operations
      const minBalance = web3.utils.toWei("1", "ether");
      assert(web3.utils.toBN(balance).gte(web3.utils.toBN(minBalance)), 
             "Paymaster should have sufficient balance");
    });

    it("should configure paymaster settings", async () => {
      const maxCostPerOp = web3.utils.toWei("0.01", "ether"); // 0.01 ETH max per operation
      
      // Set maximum cost per user operation
      await paymaster.setMaxCostPerUserOp(maxCostPerOp, { from: owner });
      
      const actualMaxCost = await paymaster.maxCostPerUserOp();
      assert.equal(actualMaxCost.toString(), maxCostPerOp, "Max cost should be set correctly");
      
      console.log("Max cost per operation:", web3.utils.fromWei(actualMaxCost, "ether"), "ETH");
    });

    it("should manage allowed senders", async () => {
      // Add user1 to allowed senders
      await paymaster.setAllowedSender(user1, true, { from: owner });
      let isAllowed = await paymaster.allowedSenders(user1);
      assert.equal(isAllowed, true, "User1 should be allowed");
      
      // Add user2 to allowed senders
      await paymaster.setAllowedSender(user2, true, { from: owner });
      isAllowed = await paymaster.allowedSenders(user2);
      assert.equal(isAllowed, true, "User2 should be allowed");
      
      console.log("Allowed senders configured: user1, user2");
    });
  });

  describe("EntryPoint Integration", () => {
    it("should handle deposits and withdrawals", async () => {
      const depositAmount = web3.utils.toWei("2", "ether");
      const withdrawAmount = web3.utils.toWei("0.5", "ether");
      
      // Deposit to EntryPoint
      await entrypoint.depositTo(user1, { from: user1, value: depositAmount });
      
      let balance = await entrypoint.balanceOf(user1);
      assert.equal(balance.toString(), depositAmount, "Deposit should be recorded");
      console.log("User1 EntryPoint balance after deposit:", web3.utils.fromWei(balance, "ether"), "ETH");
      
      // Withdraw from EntryPoint
      await entrypoint.withdrawTo(user1, withdrawAmount, { from: user1 });
      
      balance = await entrypoint.balanceOf(user1);
      const expectedBalance = web3.utils.toBN(depositAmount).sub(web3.utils.toBN(withdrawAmount));
      assert.equal(balance.toString(), expectedBalance.toString(), "Withdrawal should update balance");
      console.log("User1 EntryPoint balance after withdrawal:", web3.utils.fromWei(balance, "ether"), "ETH");
    });

    it("should track nonces correctly", async () => {
      const initialNonce = await entrypoint.getNonce(user1);
      console.log("Initial nonce for user1:", initialNonce.toString());
      
      // Nonce should start at 0 for new accounts
      assert.equal(initialNonce.toString(), "0", "Initial nonce should be 0");
    });

    it("should verify ring signature constants", async () => {
      const minRingSize = await entrypoint.MIN_RING_SIZE();
      const maxRingSize = await entrypoint.MAX_RING_SIZE();
      const verificationGasLimit = await entrypoint.VERIFICATION_GAS_LIMIT();
      
      console.log("Ring signature constraints:");
      console.log("- Min ring size:", minRingSize.toString());
      console.log("- Max ring size:", maxRingSize.toString());
      console.log("- Verification gas limit:", verificationGasLimit.toString());
      
      assert(minRingSize.toNumber() > 0, "Min ring size should be positive");
      assert(maxRingSize.toNumber() > minRingSize.toNumber(), "Max ring size should be greater than min");
    });
  });

  describe("Cross-Contract Integration", () => {
    let testAccount;
    const testSalt = 99999;

    it("should create account and verify all contract relationships", async () => {
      // Create account through factory
      const tx = await accountFactory.createAccount(user2, testSalt, { from: user2 });
      const event = tx.logs.find(log => log.event === 'AccountCreated');
      testAccount = await SimpleAccount.at(event.args.account);
      
      // Store testAccount in the test context for other tests
      this.testAccount = testAccount;
      
      // Verify account is registered in factory
      const isRegistered = await accountFactory.isAccount(testAccount.address);
      assert.equal(isRegistered, true, "Account should be registered in factory");
      
      // Verify account configuration
      const accountOwner = await testAccount.owner();
      const accountFactoryAddress = await testAccount.factory();
      const accountEntryPoint = await testAccount.entryPoint();
      
      assert.equal(accountOwner, user2, "Account owner should be user2");
      assert.equal(accountFactoryAddress, accountFactory.address, "Factory reference should be correct");
      assert.equal(accountEntryPoint, entrypoint.address, "EntryPoint reference should be correct");
      
      console.log("Cross-contract verification successful for account:", testAccount.address);
    });

    it("should handle account execution with proper gas management", async () => {
      // Check if testAccount is available from previous test
      if (!this.testAccount) {
        throw new Error("testAccount not available - previous test may have failed");
      }
      
      const testAccount = this.testAccount;
      const recipient = accounts[4];
      const transferAmount = web3.utils.toWei("1", "ether");
      
      // Fund the test account
      await web3.eth.sendTransaction({
        from: owner,
        to: testAccount.address,
        value: web3.utils.toWei("3", "ether")
      });
      
      const initialRecipientBalance = await web3.eth.getBalance(recipient);
      const initialAccountBalance = await web3.eth.getBalance(testAccount.address);
      
      // Execute transaction through account
      const tx = await testAccount.execute(recipient, transferAmount, "0x", { from: user2 });
      
      const finalRecipientBalance = await web3.eth.getBalance(recipient);
      const finalAccountBalance = await web3.eth.getBalance(testAccount.address);
      
      // Verify transfer
      const recipientIncrease = web3.utils.toBN(finalRecipientBalance).sub(web3.utils.toBN(initialRecipientBalance));
      assert.equal(recipientIncrease.toString(), transferAmount, "Recipient should receive correct amount");
      
      console.log("Transaction executed successfully:");
      console.log("- Gas used:", tx.receipt.gasUsed);
      console.log("- Transfer amount:", web3.utils.fromWei(transferAmount, "ether"), "ETH");
      console.log("- Account balance change:", web3.utils.fromWei(
        web3.utils.toBN(initialAccountBalance).sub(web3.utils.toBN(finalAccountBalance)), "ether"
      ), "ETH");
    });
  });

  describe("System Health Checks", () => {
    it("should verify all contracts are properly deployed and configured", async () => {
      // Check EntryPoint
      const entrypointOwner = await entrypoint.owner();
      assert.equal(entrypointOwner, owner, "EntryPoint owner should be correct");
      
      // Check AccountFactory
      const factoryOwner = await accountFactory.owner();
      assert.equal(factoryOwner, owner, "AccountFactory owner should be correct");
      
      // Check Paymaster
      const paymasterOwner = await paymaster.owner();
      const paymasterEntryPoint = await paymaster.entryPoint();
      assert.equal(paymasterOwner, owner, "Paymaster owner should be correct");
      assert.equal(paymasterEntryPoint, entrypoint.address, "Paymaster EntryPoint should be correct");
      
      console.log("✓ All contracts properly configured");
    });

    it("should verify contract balances and states", async () => {
      const entrypointBalance = await web3.eth.getBalance(entrypoint.address);
      const paymasterBalance = await web3.eth.getBalance(paymaster.address);
      const paymasterDeposit = await paymaster.getDeposit();
      
      console.log("Contract balances:");
      console.log("- EntryPoint ETH balance:", web3.utils.fromWei(entrypointBalance, "ether"), "ETH");
      console.log("- Paymaster ETH balance:", web3.utils.fromWei(paymasterBalance, "ether"), "ETH");
      console.log("- Paymaster deposit balance:", web3.utils.fromWei(paymasterDeposit, "ether"), "ETH");
      
      // Verify paymaster is not paused
      const isPaused = await paymaster.paused();
      assert.equal(isPaused, false, "Paymaster should not be paused");
      
      console.log("✓ All contract states healthy");
    });
  });

  after(() => {
    console.log("\n=== PAL Integration Test Summary ===");
    console.log("All integration tests completed successfully!");
    console.log("Contracts are ready for PAL backend integration.");
    console.log("=====================================");
  });
});