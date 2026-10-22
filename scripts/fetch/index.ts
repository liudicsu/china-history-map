export {};

const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
const only = onlyArg?.slice('--only='.length);

if (only) {
  console.log(`--only=${only}`);
}

console.log('no fetchers/builders registered yet');
process.exit(0);
