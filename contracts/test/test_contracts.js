const Entrypoint = artifacts.require("Entrypoint");
const AccountFactory = artifacts.require("AccountFactory");
const SimpleAccount = artifacts.require("SimpleAccount");
const Paymaster = artifacts.require("Paymaster");

contract("PAL Contract Tests", (accounts) => {
  let entrypoint;
  let accountFactory;
  let paymaster;
  let simpleAccount;
  
  const owner = accounts[0];
  const user1 = accounts[1];
  const user2 = accounts[2];
  const beneficiary = accounts[3];

  before(async () => {
    // Deploy contracts
    entrypoint = await Entrypoint.deployed();
    accountFactory = await AccountFactory.deployed();
    paymaster = await Paymaster.deployed();
    
    console.log("Contract addresses:");
    console.log("Entrypoint:", entrypoint.address);
    console.log("AccountFactory:", accountFactory.address);
    console.log("Paymaster:", paymaster.address);
  });

  describe("Entrypoint Contract", () => {
    it("should be deployed with correct owner", async () => {
      const contractOwner = await entrypoint.owner();
      assert.equal(contractOwner, owner, "Owner should be the deployer");
    });

    it("should have correct ring signature constants", async () => {
      const minRingSize = await entrypoint.MIN_RING_SIZE();
      const maxRingSize = await entrypoint.MAX_RING_SIZE();
      
      assert.equal(minRingSize.toNumber(), 5, "MIN_RING_SIZE should be 5");
      assert.equal(maxRingSize.toNumber(), 32, "MAX_RING_SIZE should be 32");
    });

    it("should allow deposits", async () => {
      const depositAmount = web3.utils.toWei("1", "ether");
      
      await entrypoint.depositTo(user1, { from: user1, value: depositAmount });
      
      const balance = await entrypoint.balanceOf(user1);
      assert.equal(balance.toString(), depositAmount, "Deposit should be recorded correctly");
    });

    it("should allow withdrawals", async () => {
      const withdrawAmount = web3.utils.toWei("0.5", "ether");
      
      await entrypoint.withdrawTo(user1, withdrawAmount, { from: user1 });
      
      const finalBalance = await entrypoint.balanceOf(user1);
      const expectedBalance = web3.utils.toWei("0.5", "ether");
      assert.equal(finalBalance.toString(), expectedBalance, "Withdrawal should update balance correctly");
    });
  });

  describe("AccountFactory Contract", () => {
    it("should be deployed with correct owner", async () => {
      const contractOwner = await accountFactory.owner();
      assert.equal(contractOwner, owner, "Owner should be the deployer");
    });

    it("should create a new account", async () => {
      const salt = 123;
      
      const tx = await accountFactory.createAccount(user1, salt, { from: owner });
      
      // Check if AccountCreated event was emitted
      const event = tx.logs.find(log => log.event === 'AccountCreated');
      assert(event, "AccountCreated event should be emitted");
      
      const accountAddress = event.args.account;
      const isAccount = await accountFactory.isAccount(accountAddress);
      assert.equal(isAccount, true, "Created address should be marked as account");
      
      // Store the account address for later tests
      simpleAccount = await SimpleAccount.at(accountAddress);
    });

    it("should return the same address for the same salt", async () => {
      const salt = 456;
      
      const predictedAddress = await accountFactory.getAddress(user2, salt);
      const tx = await accountFactory.createAccount(user2, salt, { from: owner });
      
      const event = tx.logs.find(log => log.event === 'AccountCreated');
      const actualAddress = event.args.account;
      
      assert.equal(actualAddress, predictedAddress, "Predicted and actual addresses should match");
    });
  });

  describe("SimpleAccount Contract", () => {
    it("should have correct owner and factory", async () => {
      if (!simpleAccount) {
        // Create an account if not already created
        const salt = 789;
        const tx = await accountFactory.createAccount(user1, salt, { from: owner });
        const event = tx.logs.find(log => log.event === 'AccountCreated');
        simpleAccount = await SimpleAccount.at(event.args.account);
      }
      
      const accountOwner = await simpleAccount.owner();
      const accountFactoryAddress = await simpleAccount.factory();
      
      assert.equal(accountOwner, user1, "Account owner should be user1");
      assert.equal(accountFactoryAddress, accountFactory.address, "Factory address should be correct");
    });

    it("should allow owner to execute transactions", async () => {
      const recipient = accounts[4];
      const amount = web3.utils.toWei("0.1", "ether");
      
      // Fund the account first
      await web3.eth.sendTransaction({
        from: owner,
        to: simpleAccount.address,
        value: amount
      });
      
      const initialBalance = await web3.eth.getBalance(recipient);
      
      // Execute transaction
      await simpleAccount.execute(recipient, amount, "0x", { from: user1 });
      
      const finalBalance = await web3.eth.getBalance(recipient);
      const balanceDiff = web3.utils.toBN(finalBalance).sub(web3.utils.toBN(initialBalance));
      
      assert.equal(balanceDiff.toString(), amount, "Transaction should be executed correctly");
    });
  });

  describe("Paymaster Contract", () => {
    it("should be deployed with correct owner and entrypoint", async () => {
      const contractOwner = await paymaster.owner();
      const paymasterEntrypoint = await paymaster.entryPoint();
      
      assert.equal(contractOwner, owner, "Owner should be the deployer");
      assert.equal(paymasterEntrypoint, entrypoint.address, "Entrypoint should be correct");
    });

    it("should allow deposits", async () => {
      const depositAmount = web3.utils.toWei("2", "ether");
      
      await paymaster.deposit({ from: owner, value: depositAmount });
      
      const balance = await paymaster.getDeposit();
      assert.equal(balance.toString(), depositAmount, "Deposit should be recorded correctly");
    });

    it("should allow owner to set allowed senders", async () => {
      await paymaster.setAllowedSender(user1, true, { from: owner });
      
      const isAllowed = await paymaster.allowedSenders(user1);
      assert.equal(isAllowed, true, "User1 should be added to allowed senders");
    });

    it("should allow owner to remove allowed senders", async () => {
      await paymaster.setAllowedSender(user1, false, { from: owner });
      
      const isAllowed = await paymaster.allowedSenders(user1);
      assert.equal(isAllowed, false, "User1 should be removed from allowed senders");
    });

    it("should allow owner to pause and unpause", async () => {
      await paymaster.setPaused(true, { from: owner });
      let isPaused = await paymaster.paused();
      assert.equal(isPaused, true, "Contract should be paused");
      
      await paymaster.setPaused(false, { from: owner });
      isPaused = await paymaster.paused();
      assert.equal(isPaused, false, "Contract should be unpaused");
    });
  });

  describe("Integration Tests", () => {
    it("should handle complete account creation and funding flow", async () => {
      const salt = 999;
      const fundAmount = web3.utils.toWei("1", "ether");
      
      // Create account
      const tx = await accountFactory.createAccount(user2, salt, { from: owner });
      const event = tx.logs.find(log => log.event === 'AccountCreated');
      const newAccount = await SimpleAccount.at(event.args.account);
      
      // Fund the account
      await web3.eth.sendTransaction({
        from: owner,
        to: newAccount.address,
        value: fundAmount
      });
      
      // Verify account balance
      const balance = await web3.eth.getBalance(newAccount.address);
      assert.equal(balance.toString(), fundAmount, "Account should be funded correctly");
      
      // Verify account ownership
      const accountOwner = await newAccount.owner();
      assert.equal(accountOwner, user2, "Account owner should be user2");
    });

    it("should handle paymaster funding and withdrawal", async () => {
      const depositAmount = web3.utils.toWei("3", "ether");
      const withdrawAmount = web3.utils.toWei("1", "ether");
      
      // Get initial balance
      const initialBalance = await paymaster.getDeposit();
      
      // Deposit to paymaster
      await paymaster.deposit({ from: owner, value: depositAmount });
      
      // Check deposit
      let balance = await paymaster.getDeposit();
      const expectedAfterDeposit = web3.utils.toBN(initialBalance).add(web3.utils.toBN(depositAmount));
      assert.equal(balance.toString(), expectedAfterDeposit.toString(), "Paymaster should receive deposit");
      
      // Withdraw from paymaster
      await paymaster.withdrawTo(owner, withdrawAmount, { from: owner });
      
      // Check remaining balance
      balance = await paymaster.getDeposit();
      const expectedBalance = expectedAfterDeposit.sub(web3.utils.toBN(withdrawAmount));
      assert.equal(balance.toString(), expectedBalance.toString(), "Withdrawal should update balance correctly");
    });
  });
});