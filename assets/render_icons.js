// Renders Lucide (ISC) + Simple Icons (CC0) glyphs to 512px PNGs in assets/icons/<colour>/.
const React = require('react'), { renderToStaticMarkup } = require('react-dom/server');
const sharp = require('sharp'), fs = require('fs'), path = require('path');
const lu = require('react-icons/lu'), si = require('react-icons/si');
const LU = ['LuNetwork','LuShieldCheck','LuSearch','LuSwords','LuLock','LuKeyRound','LuDatabase','LuMail','LuTerminal','LuGlobe','LuBot','LuServer','LuWrench','LuFileText','LuFlaskConical','LuGitPullRequest','LuGauge','LuScale','LuUsers','LuCode','LuBadgeCheck','LuShieldX','LuCreditCard','LuEye','LuRoute','LuFileCheck','LuUserCheck','LuBox','LuCircleCheck','LuCircleX','LuGithub','LuSkull','LuMap','LuCrosshair','LuShield','LuHardDrive','LuCloudOff','LuLaptop','LuFileJson','LuWorkflow','LuRadar','LuClipboardCheck'];
const SI = ['SiTypescript','SiReact','SiDocker','SiGithubactions','SiAnthropic','SiNodedotjs','SiOllama','SiPnpm','SiCytoscapedotjs','SiModelcontextprotocol'];
const COLOURS = { cyan: '#22D3EE', red: '#F43F5E', green: '#22C55E', white: '#E8EEF7', muted: '#94A3B8' };
(async () => {
  for (const [cname, hex] of Object.entries(COLOURS)) {
    const dir = path.join(__dirname, 'icons', cname); fs.mkdirSync(dir, { recursive: true });
    for (const n of [...LU, ...SI]) {
      const C = lu[n] || si[n]; if (!C) throw new Error('missing icon ' + n);
      const svg = renderToStaticMarkup(React.createElement(C, { color: hex, size: 512 }));
      await sharp(Buffer.from(svg)).png().toFile(path.join(dir, n + '.png'));
    }
  }
  console.log('rendered', LU.length + SI.length, 'icons x', Object.keys(COLOURS).length, 'colours');
})();
