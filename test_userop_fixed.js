const axios = require('axios');

// PAL Backend URL
const PAL_RPC_URL = 'http://localhost:8546';

// Contract addresses from deployment
const ENTRYPOINT_ADDRESS = '0xBc53027c52B0Ee6ad90347b8D03A719f30d9d7aB';
const ACCOUNT_FACTORY_ADDRESS = '0x5FbDB2315678afecb367f032d93F642f64180aa3';
const PAYMASTER_ADDRESS = '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512';

// Test account data
const TEST_ACCOUNT_ADDRESS = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const TEST_PRIVATE_KEY = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d';

async function makeRPCCall(method, params) {
    try {
        const response = await axios.post(PAL_RPC_URL, {
            jsonrpc: '2.0',
            method: method,
            params: params,
            id: Date.now()
        }, {
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        return response.data;
    } catch (error) {
        console.error(`Error making RPC call ${method}:`, error.message);
        if (error.response) {
            console.error('Response data:', error.response.data);
        }
        throw error;
    }
}

async function testBasicRPCMethods() {
    console.log('=== Testing Basic RPC Methods ===');
    
    // Test chain ID
    const chainId = await makeRPCCall('eth_chainId', []);
    console.log('Chain ID:', chainId.result);
    
    // Test block number
    const blockNumber = await makeRPCCall('eth_blockNumber', []);
    console.log('Block Number:', parseInt(blockNumber.result, 16));
    
    // Test getting account balance
    const balance = await makeRPCCall('eth_getBalance', [TEST_ACCOUNT_ADDRESS, 'latest']);
    console.log('Test Account Balance:', parseInt(balance.result, 16) / 1e18, 'ETH');
}

async function testUserOperationEstimation() {
    console.log('\n=== Testing UserOperation Gas Estimation ===');
    
    // Create a UserOperation with proper format for Go JSON unmarshaling
    const userOp = {
        sender: TEST_ACCOUNT_ADDRESS,
        nonce: "0",  // String representation of number
        initCode: "0x",
        callData: "0x",
        callGasLimit: "21000",  // Decimal string
        verificationGasLimit: "21000",
        preVerificationGas: "21000",
        maxFeePerGas: "1000000000",  // 1 gwei in decimal
        maxPriorityFeePerGas: "1000000000",
        paymasterAndData: "0x",
        signature: "0x",
        // PAL-specific fields - need at least 5 addresses for ring
        ringPubKeys: [
            "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
            "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
            "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
            "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65",
            "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc"
        ],
        keyImage: "0x1111111111111111111111111111111111111111111111111111111111111111"
    };
    
    try {
        const estimation = await makeRPCCall('eth_estimateUserOperationGas', [userOp, ENTRYPOINT_ADDRESS]);
        console.log('Gas Estimation Result:', estimation);
    } catch (error) {
        console.log('Gas estimation failed:', error.message);
    }
}

async function testUserOperationSubmission() {
    console.log('\n=== Testing UserOperation Submission ===');
    
    // Create a more complete UserOperation with proper signature
    const userOp = {
        sender: TEST_ACCOUNT_ADDRESS,
        nonce: "0",
        initCode: "0x",
        callData: "0x",
        callGasLimit: "21000",
        verificationGasLimit: "21000", 
        preVerificationGas: "21000",
        maxFeePerGas: "1000000000",
        maxPriorityFeePerGas: "1000000000",
        paymasterAndData: "0x",
        signature: "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
        // PAL-specific fields - need at least 5 addresses for ring
        ringPubKeys: [
            "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
            "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
            "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
            "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65",
            "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc"
        ],
        keyImage: "0x1111111111111111111111111111111111111111111111111111111111111111"
    };
    
    try {
        const result = await makeRPCCall('eth_sendUserOperation', [userOp, ENTRYPOINT_ADDRESS]);
        console.log('UserOperation Submission Result:', result);
        return result.result; // Return the UserOp hash
    } catch (error) {
        console.log('UserOperation submission failed:', error.message);
        return null;
    }
}

async function testUserOperationReceipt(userOpHash) {
    if (!userOpHash) {
        console.log('\n=== Skipping UserOperation Receipt Test (no hash) ===');
        return;
    }
    
    console.log('\n=== Testing UserOperation Receipt ===');
    
    try {
        const receipt = await makeRPCCall('eth_getUserOperationReceipt', [userOpHash]);
        console.log('UserOperation Receipt:', receipt);
    } catch (error) {
        console.log('UserOperation receipt retrieval failed:', error.message);
    }
}

async function testSupportedEntryPoints() {
    console.log('\n=== Testing Supported EntryPoints ===');
    
    try {
        const entryPoints = await makeRPCCall('eth_supportedEntryPoints', []);
        console.log('Supported EntryPoints:', entryPoints);
    } catch (error) {
        console.log('Supported EntryPoints query failed:', error.message);
    }
}

async function testMempoolStats() {
    console.log('\n=== Testing Mempool Statistics ===');
    
    try {
        // This might not be a standard method, but let's try
        const stats = await makeRPCCall('pal_getMempoolStats', []);
        console.log('Mempool Stats:', stats);
    } catch (error) {
        console.log('Mempool stats query failed (expected):', error.message);
    }
}

async function runAllTests() {
    console.log('Starting PAL Backend Integration Tests (Fixed Format)...\n');
    
    try {
        await testBasicRPCMethods();
        await testUserOperationEstimation();
        const userOpHash = await testUserOperationSubmission();
        await testUserOperationReceipt(userOpHash);
        await testSupportedEntryPoints();
        await testMempoolStats();
        
        console.log('\n=== All Tests Completed ===');
    } catch (error) {
        console.error('Test suite failed:', error.message);
    }
}

// Run the tests
runAllTests();