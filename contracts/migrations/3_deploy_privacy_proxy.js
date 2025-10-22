const PrivacyProxy = artifacts.require("PrivacyProxy");

module.exports = async function (deployer, network, accounts) {
  console.log("Deploying PrivacyProxy contract...");
  console.log("Network:", network);
  console.log("Deployer account:", accounts[0]);

  // Deploy PrivacyProxy
  await deployer.deploy(PrivacyProxy);
  const privacyProxy = await PrivacyProxy.deployed();

  console.log("PrivacyProxy deployed to:", privacyProxy.address);

  // Initialize with some basic decoy addresses for ETH
  const decoyAddresses = [
    accounts[1], // Use actual accounts from Ganache
    accounts[2],
    accounts[3],
    accounts[4],
    accounts[5]
  ];

  console.log("Adding initial decoy addresses for ETH...");
  await privacyProxy.addDecoys("0x0000000000000000000000000000000000000000", decoyAddresses);

  console.log("Setting minimum decoy pool size for ETH...");
  await privacyProxy.setMinDecoyPoolSize("0x0000000000000000000000000000000000000000", 3);

  const poolSize = await privacyProxy.getDecoyPoolSize("0x0000000000000000000000000000000000000000");
  console.log("Initial decoy pool size:", poolSize.toString());

  console.log("PrivacyProxy deployment completed!");
  
  // Save deployment info to file
  const fs = require('fs');
  const path = require('path');
  
  const deploymentInfo = {
    network: network,
    privacyProxy: privacyProxy.address,
    deployer: accounts[0],
    timestamp: new Date().toISOString(),
    decoyPoolSize: poolSize.toString()
  };

  const deploymentsDir = path.join(__dirname, '..', 'deployments');
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir);
  }

  const deploymentFile = path.join(deploymentsDir, `${network}_privacy_deployment.json`);
  fs.writeFileSync(deploymentFile, JSON.stringify(deploymentInfo, null, 2));
  
  console.log("Deployment info saved to:", deploymentFile);
};