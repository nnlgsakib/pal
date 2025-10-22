const Entrypoint = artifacts.require("Entrypoint");
const AccountFactory = artifacts.require("AccountFactory");
const Paymaster = artifacts.require("Paymaster");

module.exports = async function (deployer, network, accounts) {
  console.log("Deploying PAL contracts to network:", network);
  console.log("Using deployer account:", accounts[0]);

  try {
    // Deploy EntryPoint first (no dependencies)
    console.log("Deploying EntryPoint...");
    await deployer.deploy(Entrypoint);
    const entrypoint = await Entrypoint.deployed();
    console.log("EntryPoint deployed at:", entrypoint.address);

    // Deploy AccountFactory (depends on EntryPoint)
    console.log("Deploying AccountFactory...");
    await deployer.deploy(AccountFactory, entrypoint.address);
    const accountFactory = await AccountFactory.deployed();
    console.log("AccountFactory deployed at:", accountFactory.address);

    // Deploy Paymaster (depends on EntryPoint)
    console.log("Deploying Paymaster...");
    await deployer.deploy(Paymaster, entrypoint.address);
    const paymaster = await Paymaster.deployed();
    console.log("Paymaster deployed at:", paymaster.address);

    // Log all deployed addresses for reference
    console.log("\n=== PAL Contract Deployment Summary ===");
    console.log("EntryPoint:", entrypoint.address);
    console.log("AccountFactory:", accountFactory.address);
    console.log("Paymaster:", paymaster.address);
    console.log("Network:", network);
    console.log("Deployer:", accounts[0]);

    // Save deployment info to a JSON file for later use
    const fs = require('fs');
    const deploymentInfo = {
      network: network,
      deployer: accounts[0],
      timestamp: new Date().toISOString(),
      contracts: {
        Entrypoint: entrypoint.address,
        AccountFactory: accountFactory.address,
        Paymaster: paymaster.address
      }
    };

    fs.writeFileSync(
      `./deployments/${network}_deployment.json`,
      JSON.stringify(deploymentInfo, null, 2)
    );
    console.log(`Deployment info saved to ./deployments/${network}_deployment.json`);

  } catch (error) {
    console.error("Deployment failed:", error);
    throw error;
  }
};