const { ethers } = require("hardhat");

async function main() {
    console.log("Deploying PrivacyProxy contract...");

    // Get the deployer account
    const [deployer] = await ethers.getSigners();
    console.log("Deploying with account:", deployer.address);
    console.log("Account balance:", (await deployer.getBalance()).toString());

    // Deploy PrivacyProxy
    const PrivacyProxy = await ethers.getContractFactory("PrivacyProxy");
    const privacyProxy = await PrivacyProxy.deploy();

    await privacyProxy.deployed();

    console.log("PrivacyProxy deployed to:", privacyProxy.address);

    // Initialize with some basic decoy addresses for ETH
    const decoyAddresses = [
        "0x742d35Cc6634C0532925a3b8D4C9db96C4b4d0b1",
        "0x8ba1f109551bD432803012645Hac136c22C4e5c3",
        "0x2546BcD3c84621e976D8185a91A922aE77ECEc30",
        "0xbDA5747bFD65F08deb54cb465eB87D40e51B197E",
        "0xdD2FD4581271e230360230F9337D5c0430Bf44C0"
    ];

    console.log("Adding initial decoy addresses for ETH...");
    await privacyProxy.addDecoys(ethers.constants.AddressZero, decoyAddresses);

    console.log("Setting minimum decoy pool size for ETH...");
    await privacyProxy.setMinDecoyPoolSize(ethers.constants.AddressZero, 3);

    console.log("Deployment completed!");
    console.log("Contract address:", privacyProxy.address);
    console.log("Initial decoy pool size:", await privacyProxy.getDecoyPoolSize(ethers.constants.AddressZero));

    // Save deployment info
    const deploymentInfo = {
        network: await ethers.provider.getNetwork(),
        privacyProxy: privacyProxy.address,
        deployer: deployer.address,
        blockNumber: await ethers.provider.getBlockNumber(),
        timestamp: new Date().toISOString()
    };

    console.log("\nDeployment Info:");
    console.log(JSON.stringify(deploymentInfo, null, 2));
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });