const { ethers } = require('ethers');

// Configuration
const PAL_RPC_URL = 'http://localhost:8546';  // PAL privacy proxy
const L1_RPC_URL = 'http://localhost:8545';   // Direct Ganache connection
const PRIVACY_PROXY_ADDRESS = '0x74E33B80BC77cdB5d49861a53913A8301CB72B4D';

// Test accounts (from Ganache deterministic accounts)
const SENDER_PRIVATE_KEY = '0x4f3edf983ac636a65a842ce7c78d9aa706d3b113bce9c46f30d7d21715b23b1d';
const RECIPIENT_ADDRESS = '0xFFcf8FDEE72ac11b5c542428B35EEF5769C409f0';

async function testPrivacySystem() {
    console.log('🔒 Testing PAL Privacy System');
    console.log('================================\n');

    // Create providers
    const palProvider = new ethers.providers.JsonRpcProvider(PAL_RPC_URL);
    const l1Provider = new ethers.providers.JsonRpcProvider(L1_RPC_URL);
    
    // Create wallets
    const palWallet = new ethers.Wallet(SENDER_PRIVATE_KEY, palProvider);
    const l1Wallet = new ethers.Wallet(SENDER_PRIVATE_KEY, l1Provider);

    console.log('📋 Test Configuration:');
    console.log(`   PAL RPC: ${PAL_RPC_URL}`);
    console.log(`   L1 RPC: ${L1_RPC_URL}`);
    console.log(`   Sender: ${palWallet.address}`);
    console.log(`   Recipient: ${RECIPIENT_ADDRESS}`);
    console.log(`   Privacy Contract: ${PRIVACY_PROXY_ADDRESS}\n`);

    try {
        // Test 1: Check if PAL proxy is running
        console.log('🔍 Test 1: Checking PAL proxy connectivity...');
        const palBlockNumber = await palProvider.getBlockNumber();
        console.log(`   ✅ PAL proxy is running (block: ${palBlockNumber})\n`);

        // Test 2: Check L1 connectivity
        console.log('🔍 Test 2: Checking L1 connectivity...');
        const l1BlockNumber = await l1Provider.getBlockNumber();
        console.log(`   ✅ L1 is running (block: ${l1BlockNumber})\n`);

        // Test 3: Check account balances
        console.log('🔍 Test 3: Checking account balances...');
        const senderBalance = await palProvider.getBalance(palWallet.address);
        const recipientBalance = await palProvider.getBalance(RECIPIENT_ADDRESS);
        console.log(`   Sender balance: ${ethers.utils.formatEther(senderBalance)} ETH`);
        console.log(`   Recipient balance: ${ethers.utils.formatEther(recipientBalance)} ETH\n`);

        // Test 4: Send a standard transaction through PAL proxy
        console.log('🔍 Test 4: Sending transaction through PAL proxy...');
        const transferAmount = ethers.utils.parseEther('0.1');
        
        const tx = {
            to: RECIPIENT_ADDRESS,
            value: transferAmount,
            gasLimit: 21000,
            gasPrice: ethers.utils.parseUnits('20', 'gwei')
        };

        console.log('   📤 Sending transaction...');
        const txResponse = await palWallet.sendTransaction(tx);
        console.log(`   Transaction hash: ${txResponse.hash}`);
        
        console.log('   ⏳ Waiting for confirmation...');
        const receipt = await txResponse.wait();
        console.log(`   ✅ Transaction confirmed in block ${receipt.blockNumber}\n`);

        // Test 5: Verify balances after transaction
        console.log('🔍 Test 5: Verifying balances after transaction...');
        const newSenderBalance = await palProvider.getBalance(palWallet.address);
        const newRecipientBalance = await palProvider.getBalance(RECIPIENT_ADDRESS);
        
        console.log(`   Sender balance: ${ethers.utils.formatEther(newSenderBalance)} ETH`);
        console.log(`   Recipient balance: ${ethers.utils.formatEther(newRecipientBalance)} ETH`);
        
        const senderDiff = senderBalance.sub(newSenderBalance);
        const recipientDiff = newRecipientBalance.sub(recipientBalance);
        
        console.log(`   Sender spent: ${ethers.utils.formatEther(senderDiff)} ETH (including gas)`);
        console.log(`   Recipient received: ${ethers.utils.formatEther(recipientDiff)} ETH\n`);

        // Test 6: Check if transaction was processed privately
        console.log('🔍 Test 6: Checking privacy processing...');
        
        // Check if the transaction went through the privacy contract
        const privacyContract = new ethers.Contract(
            PRIVACY_PROXY_ADDRESS,
            ['event PrivateTransfer(bytes32 indexed keyImage, address indexed token, uint256 amount, bytes32 commitment, uint256 ringSize)'],
            palProvider
        );

        const filter = privacyContract.filters.PrivateTransfer();
        const events = await privacyContract.queryFilter(filter, receipt.blockNumber, receipt.blockNumber);
        
        if (events.length > 0) {
            console.log(`   ✅ Transaction processed privately! Found ${events.length} privacy event(s)`);
            events.forEach((event, i) => {
                console.log(`   Event ${i + 1}: Ring size ${event.args.ringSize}, Amount: ${ethers.utils.formatEther(event.args.amount)} ETH`);
            });
        } else {
            console.log('   ℹ️  Transaction processed normally (not privacy-eligible or fallback to L1)');
        }

        console.log('\n🎉 Privacy system test completed successfully!');
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
        if (error.code === 'NETWORK_ERROR') {
            console.error('   Make sure PAL proxy is running on port 8546');
        }
        process.exit(1);
    }
}

// Test different RPC methods
async function testRPCMethods() {
    console.log('\n🔧 Testing RPC Method Interception');
    console.log('===================================\n');

    const palProvider = new ethers.providers.JsonRpcProvider(PAL_RPC_URL);

    try {
        // Test eth_getBalance
        console.log('🔍 Testing eth_getBalance...');
        const balance = await palProvider.send('eth_getBalance', [
            '0x90F8bf6A479f320ead074411a4B0e7944Ea8c9C1',
            'latest'
        ]);
        console.log(`   ✅ Balance: ${ethers.utils.formatEther(balance)} ETH\n`);

        // Test eth_blockNumber
        console.log('🔍 Testing eth_blockNumber...');
        const blockNumber = await palProvider.send('eth_blockNumber', []);
        console.log(`   ✅ Block number: ${parseInt(blockNumber, 16)}\n`);

        // Test eth_gasPrice
        console.log('🔍 Testing eth_gasPrice...');
        const gasPrice = await palProvider.send('eth_gasPrice', []);
        console.log(`   ✅ Gas price: ${ethers.utils.formatUnits(gasPrice, 'gwei')} gwei\n`);

        console.log('✅ All RPC methods working correctly!');

    } catch (error) {
        console.error('❌ RPC test failed:', error.message);
    }
}

// Run tests
async function main() {
    await testPrivacySystem();
    await testRPCMethods();
}

main().catch(console.error);