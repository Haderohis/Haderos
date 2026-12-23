// Dessins des guides d'entretien : schémas originaux, au trait, dans les couleurs du thème.
// Blanc = la pièce, gris = le décor, orange = ce qu'on regarde ou le geste à faire.

const DIM = 'fill-none stroke-muted/60'
const INK = 'fill-none stroke-dark'
const HOT = 'fill-none stroke-warn'
const BODY = 'fill-elevated stroke-dark'

function Arrow({ from: [x1, y1], to: [x2, y2], both }) {
  const a = Math.atan2(y2 - y1, x2 - x1)
  const tip = (x, y, dir) => `M${x - 8 * Math.cos(dir - 0.5)} ${y - 8 * Math.sin(dir - 0.5)}L${x} ${y}L${x - 8 * Math.cos(dir + 0.5)} ${y - 8 * Math.sin(dir + 0.5)}`
  return <path className={HOT} strokeWidth="2.6" d={`M${x1} ${y1}L${x2} ${y2}${tip(x2, y2, a)}${both ? tip(x1, y1, a + Math.PI) : ''}`} />
}
const Cloth = ({ x, y }) => (
  <g transform={`translate(${x} ${y})`}>
    <path className="fill-dark stroke-none" d="M-26 -14C-16 -24 -4 -14 6 -20C18 -26 28 -16 26 -2C24 10 28 18 14 20C2 22 -4 14 -14 19C-28 24 -30 10 -27 2Z" />
    <path className="fill-none stroke-base/40" d="M-16 -8C-8 -2 0 -12 10 -8M-14 6C-4 12 4 2 16 8" />
  </g>
)
const Good = ({ x, y }) => <g transform={`translate(${x} ${y})`}><circle r="10" className="fill-success stroke-none" /><path className="fill-none stroke-base" strokeWidth="2.4" d="M-4.5 .5L-1 4L5 -3.5" /></g>
const Bad = ({ x, y }) => <g transform={`translate(${x} ${y})`}><circle r="10" className="fill-danger stroke-none" /><path className="fill-none stroke-base" strokeWidth="2.4" d="M-4 -4L4 4M4 -4L-4 4" /></g>
const Label = ({ x, y, children }) => <text x={x} y={y} textAnchor="middle" className="fill-muted stroke-none text-[11px] font-medium">{children}</text>
const Drop = ({ x, y, hot }) => <path transform={`translate(${x} ${y})`} className={hot ? 'fill-warn stroke-none' : 'fill-dark/70 stroke-none'} d="M0 -7C4 -1 5 1 5 3.5A5 5 0 0 1 -5 3.5C-5 1 -4 -1 0 -7Z" />
const Thread = ({ x, y1, y2 }) => (
  <g>
    <rect x={x - 6} y={y1} width="12" height={y2 - y1} rx="2" className={BODY} />
    <path className="fill-none stroke-dark/70" strokeWidth="1.4" d={Array.from({ length: Math.floor((y2 - y1 - 6) / 6) }, (_, i) => `M${x - 6} ${y1 + 8 + i * 6}L${x + 6} ${y1 + 4 + i * 6}`).join('')} />
  </g>
)
const Can = ({ x, y }) => ( // bombe d'air, buse vers la droite
  <g transform={`translate(${x} ${y})`}>
    <rect x="-16" y="0" width="32" height="62" rx="6" className={BODY} />
    <path className={INK} d="M-16 14H16M-9 0V-8H9V0" />
    <path className={INK} d="M9 -4H34" />
    <Label x="0" y="40">AIR</Label>
  </g>
)
const Puff = ({ x, y }) => <path transform={`translate(${x} ${y})`} className={HOT} strokeWidth="2.4" d="M0 0H26M0 -9L24 -17M0 9L24 17" />

// La P1S vue de face, l'AMS posé dessus. `hi` : partie mise en avant.
function Machine({ hi }) {
  const on = (k) => (hi === k ? HOT : DIM)
  const w = (k) => (hi === k ? 4 : 2)
  return (
    <g>
      <rect x="100" y="42" width="120" height="112" rx="8" className={BODY} />
      <rect x="109" y="51" width="102" height="94" rx="4" className={DIM} />
      <rect x="122" y="6" width="76" height="32" rx="7" className={hi === 'ams' ? 'fill-warn/15 stroke-warn' : BODY} strokeWidth={hi === 'ams' ? 3 : 2} />
      {[134, 151, 169, 186].map(x => <circle key={x} cx={x} cy="23" r="7" className={hi === 'ams' ? HOT : DIM} />)}
      <path className={on('tube')} strokeWidth={w('tube')} d="M198 26C248 26 246 58 206 57C184 56 162 48 160 62" />
      <path className={on('yz')} strokeWidth={w('yz')} d="M112 54L122 62M208 54L198 62M116 78V142M204 78V142" />
      {[126, 160, 194].map(x => <path key={x} className={on('screws')} strokeWidth={hi === 'screws' ? 5 : 3} strokeDasharray="3 2" strokeLinecap="butt" d={`M${x} ${x === 160 ? 94 : 80}V142`} />)}
      <path className={on('x')} strokeWidth={w('x')} d="M113 69H207M113 75H207" />
      <rect x="148" y="61" width="24" height="25" rx="4" className={hi === 'head' || hi === 'fan' ? 'fill-elevated stroke-warn' : BODY} strokeWidth={hi === 'head' || hi === 'fan' ? 3 : 2} />
      <path className={hi === 'head' ? HOT : INK} d="M157 86L160 91L163 86" />
      <circle cx="160" cy="73" r="6" className={on('fan')} />
      <rect x="110" y="96" width="8" height="28" rx="2" className={hi === 'fan' ? 'fill-warn stroke-warn' : 'fill-none stroke-none'} />
      <rect x="121" y="112" width="78" height="6" rx="2" className={hi === 'plate' ? 'fill-warn stroke-warn' : 'fill-dark/70 stroke-none'} />
    </g>
  )
}

// Tête d'impression en gros plan
const Head = ({ children, open }) => (
  <g>
    <rect x="118" y="18" width="84" height="104" rx="12" className={BODY} />
    <path className={INK} d="M150 122L160 138L170 122" />
    <path className={INK} strokeWidth="4" d="M160 4V18" />
    {open && <rect x="128" y="28" width="64" height="84" rx="8" className={DIM} />}
    {children}
  </g>
)
const Gear = ({ x, y, r = 16, hot }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r={r} strokeWidth="5" strokeDasharray={`${(r * Math.PI) / 8} ${(r * Math.PI) / 8}`} strokeLinecap="butt" className={hot ? HOT : INK} />
    <circle r={r - 4} className={hot ? 'fill-warn/25 stroke-warn' : BODY} /><circle r="3" className={hot ? 'fill-warn stroke-none' : 'fill-dark stroke-none'} />
  </g>
)
const Tube = ({ d }) => <><path className={INK} strokeWidth="13" strokeLinecap="butt" d={d} /><path className="fill-none stroke-elevated" strokeWidth="8" strokeLinecap="butt" d={d} /></>
// Raccord : bague à enfoncer pour libérer le tube
const Fitting = () => <><rect x="50" y="52" width="62" height="56" rx="8" className={BODY} /><rect x="112" y="64" width="12" height="32" rx="3" className="fill-warn stroke-warn" /></>

const SCENES = {
  machine: Machine,
  power: () => (
    <g>
      <rect x="196" y="38" width="74" height="84" rx="14" className={BODY} />
      <circle cx="233" cy="80" r="24" className={DIM} /><circle cx="224" cy="80" r="3.5" className="fill-dark stroke-none" /><circle cx="242" cy="80" r="3.5" className="fill-dark stroke-none" />
      <path className={INK} strokeWidth="5" d="M20 112C50 112 40 80 74 80" />
      <path className={BODY} d="M74 60H100C112 60 118 68 118 80S112 100 100 100H74Z" /><path className={INK} strokeWidth="4" d="M118 72H132M118 88H132" />
      <Arrow from={[182, 80]} to={[146, 80]} />
    </g>
  ),
  plateOut: () => (
    <g>
      <path className={DIM} d="M96 98L224 98L252 134H68Z" />
      <path className="fill-elevated stroke-dark" d="M100 58H220L246 92H74Z" />
      <path className="fill-none stroke-dark/40" d="M106 68H214M98 80H222" />
      <Arrow from={[160, 48]} to={[160, 14]} />
      <path className={HOT} strokeWidth="4" d="M74 92L87 75M246 92L233 75" />
    </g>
  ),
  plateWash: () => (
    <g>
      <rect x="70" y="54" width="150" height="88" rx="8" className={BODY} />
      <path className={INK} strokeWidth="5" d="M92 8V22H124V34" />{[[112, 44], [126, 48], [120, 62]].map(([x, y]) => <Drop key={y} x={x} y={y} />)}
      <rect x="146" y="78" width="54" height="30" rx="8" className="fill-warn/25 stroke-warn" />
      {[[146, 72, 6], [160, 66, 8], [177, 70, 5], [208, 86, 6], [204, 72, 4]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} className={INK} strokeWidth="1.5" />)}
      <Arrow from={[142, 122]} to={[206, 122]} both />
      <rect x="248" y="70" width="32" height="60" rx="7" className={BODY} /><path className={INK} d="M258 70V58H270V70M264 58V50H274" /><Drop x={264} y={100} hot />
    </g>
  ),
  plateDry: () => (
    <g>
      <rect x="84" y="26" width="152" height="108" rx="8" className={BODY} /><path className="fill-none stroke-dark/30" d="M100 46H220M100 62H220M100 98H220M100 114H220" />
      <Cloth x={160} y={80} /><Arrow from={[108, 80]} to={[128, 80]} /><Arrow from={[192, 80]} to={[214, 80]} />
      <Good x={236} y={28} />
    </g>
  ),
  fanBlow: () => (
    <g>
      <rect x="164" y="26" width="108" height="108" rx="14" className={BODY} /><circle cx="218" cy="80" r="44" className={DIM} />
      {[0, 60, 120, 180, 240, 300].map(a => <path key={a} transform={`rotate(${a} 218 80)`} className="fill-dark/25 stroke-dark" d="M218 68C224 56 236 48 246 50C242 60 234 70 226 74Z" />)}
      <circle cx="218" cy="80" r="10" className={BODY} />
      <path className={HOT} strokeWidth="5" d="M218 80V142" /><circle cx="218" cy="80" r="4" className="fill-warn stroke-none" />
      <Can x={60} y={72} /><Puff x={104} y={68} />
    </g>
  ),
  soakCloth: () => (
    <g>
      <rect x="66" y="52" width="48" height="88" rx="9" className={BODY} /><path className={INK} d="M80 52V38H100V52M78 38V22H112L118 32H102V38M82 26L70 36" />
      <Label x="90" y="100">IPA</Label>
      <Drop x={142} y={34} hot /><Drop x={160} y={50} hot /><Drop x={148} y={60} hot />
      <g transform="translate(206 92) scale(1.5)"><Cloth x={0} y={0} /></g>
    </g>
  ),
  rodsWipe: ({ steel }) => (
    <g>
      <rect x="18" y="34" width="26" height="92" rx="6" className={BODY} /><rect x="276" y="34" width="26" height="92" rx="6" className={BODY} />
      {[62, 98].map(y => (
        <g key={y}>
          <rect x="44" y={y - 7} width="232" height="14" className={steel ? 'fill-dark/60 stroke-dark' : 'fill-base stroke-dark'} />
          {steel ? <path className="stroke-elevated" d={`M50 ${y - 2}H270`} /> : <path className="fill-none stroke-dark/30" strokeWidth="1.4" d={Array.from({ length: 22 }, (_, i) => `M${50 + i * 10} ${y + 6}L${58 + i * 10} ${y - 6}`).join('')} />}
        </g>
      ))}
      <Cloth x={150} y={62} /><Cloth x={150} y={98} />
      <Arrow from={[70, 134]} to={[250, 134]} both />
    </g>
  ),
  headSlide: () => (
    <g>
      <path className={INK} strokeWidth="5" d="M30 58H290M30 76H290" />
      <rect x="66" y="36" width="50" height="64" rx="8" className={DIM} strokeDasharray="5 5" /><rect x="204" y="36" width="50" height="64" rx="8" className={BODY} /><path className={INK} d="M221 100L229 112L237 100" />
      <Arrow from={[126, 122]} to={[196, 122]} both />
      <Label x="161" y="146">10 à 20 fois</Label>
    </g>
  ),
  headOpen: ({ close }) => (
    <g transform="translate(-48 0)">
      <Head open><Gear x={160} y={60} r={13} /></Head>
      <path className={DIM} strokeWidth="3" d="M190 104C214 132 236 128 252 108" />
      <rect x="236" y="20" width="72" height="92" rx="10" className="fill-warn/15 stroke-warn" /><circle cx="272" cy="62" r="20" className={HOT} />
      <Arrow from={[close ? 230 : 204, 50]} to={[close ? 206 : 230, 50]} />
    </g>
  ),
  gearBlow: () => (
    <g transform="translate(40 0)">
      <Head open><Gear x={148} y={62} hot /><Gear x={178} y={62} r={12} /></Head>
      {[[140, 88], [152, 94], [166, 90], [176, 98]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.8" className="fill-dark stroke-none" />)}
      <Can x={20} y={68} /><Puff x={64} y={64} />
    </g>
  ),
  bladeCheck: () => (
    <g>
      {[[88, true], [232, false]].map(([x, ok]) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <path className="fill-dark/25 stroke-dark" d={ok ? 'M-40 26H40V74L-40 98Z' : 'M-40 26H40V72L28 80L18 76L8 86L-4 80L-14 92L-24 86L-40 94Z'} />
          <circle cx="0" cy="46" r="7" className={DIM} />
          <path className={ok ? 'fill-none stroke-success' : 'fill-none stroke-danger'} strokeWidth="3.5" d={ok ? 'M40 74L-40 98' : 'M40 72L28 80L18 76L8 86L-4 80L-14 92L-24 86L-40 94'} />
          <Label x="0" y="126">{ok ? 'Nette : on garde' : 'Émoussée : on change'}</Label>
          {ok ? <Good x={40} y={26} /> : <Bad x={40} y={26} />}
        </g>
      ))}
    </g>
  ),
  bladeSwap: () => (
    <g>
      <rect x="54" y="52" width="150" height="56" rx="10" className={BODY} />
      <path className="fill-dark/25 stroke-dark" d="M92 108H140V126L92 138Z" />
      <circle cx="176" cy="80" r="12" className="fill-warn/25 stroke-warn" /><path className={HOT} d="M170 80H182" />
      <path className={INK} strokeWidth="6" d="M182 74L252 28L272 54" />
      <path className={HOT} strokeWidth="2.6" d="M206 96A34 34 0 0 0 214 70M206 96L217 92M206 96L203 85" />
      <Arrow from={[108, 14]} to={[108, 46]} /><Label x="150" y="28">garder appuyé</Label>
    </g>
  ),
  screwWipe: () => <g><Thread x={110} y1={10} y2={150} /><Thread x={210} y1={10} y2={150} /><Cloth x={110} y={78} /><Arrow from={[160, 30]} to={[160, 128]} both /></g>,
  screwGrease: () => (
    <g>
      <Thread x={210} y1={10} y2={150} />
      <path className="fill-warn stroke-none" d="M201 48C196 60 205 66 201 78C197 90 205 96 202 106H218C223 94 215 88 219 76C223 64 215 58 218 48Z" opacity=".75" />
      <path className={BODY} d="M60 60L128 70L146 78L128 86L60 98Z" /><path className={INK} strokeWidth="5" d="M56 58V100" /><path className={INK} strokeWidth="4" d="M146 78H164" />
      <Label x="100" y="83">GRAISSE</Label><Arrow from={[172, 78]} to={[196, 78]} />
    </g>
  ),
  bedMove: () => (
    <g>
      {[84, 160, 236].map(x => <Thread key={x} x={x} y1={10} y2={150} />)}
      <rect x="56" y="38" width="208" height="12" rx="4" className="fill-none stroke-muted" strokeDasharray="5 5" /><rect x="56" y="108" width="208" height="12" rx="4" className="fill-dark stroke-none" />
      <Arrow from={[288, 46]} to={[288, 112]} both /><Label x="122" y="84">3 ou 4 fois</Label>
    </g>
  ),
  screwNut: () => (
    <g>
      <Thread x={160} y1={10} y2={150} /><path className="fill-warn/75 stroke-none" d="M146 78C138 66 150 62 154 56H166C170 62 182 66 174 78Z" />
      <rect x="126" y="78" width="68" height="26" rx="6" className={BODY} /><path className={INK} d="M96 104H224" strokeWidth="4" />
      <Cloth x={232} y={64} /><Arrow from={[200, 66]} to={[180, 68]} />
    </g>
  ),
  oilCloth: () => (
    <g>
      <path className={BODY} d="M70 74H118V136A8 8 0 0 1 110 144H78A8 8 0 0 1 70 136Z" transform="rotate(38 94 100)" /><path className={INK} strokeWidth="4" d="M116 78L140 48" />
      <Drop x={150} y={62} hot /><Drop x={158} y={82} hot />
      <g transform="translate(212 104) scale(1.45)"><Cloth x={0} y={0} /></g><Label x="60" y="36">HUILE LÉGÈRE</Label>
    </g>
  ),
  tubeCheck: () => (
    <g>
      <Tube d="M24 46H214" /><Good x={250} y={46} /><Label x="120" y="74">Lisse, bout net</Label>
      <Tube d="M24 104H96C108 104 110 118 122 116C134 114 136 104 148 104H214" /><path className="fill-none stroke-danger" strokeWidth="2.2" d="M50 98V110M58 97V109M178 98L184 110M188 97L194 109" /><Bad x={250} y={104} /><Label x="120" y="142">Rayé, plié ou écrasé</Label>
    </g>
  ),
  tubePull: () => <g><Tube d="M124 80H290" /><Fitting /><Arrow from={[138, 44]} to={[114, 44]} /><Label x="168" y="34">1. appuyer</Label><Arrow from={[206, 116]} to={[262, 116]} /><Label x="234" y="142">2. tirer</Label></g>,
  tubePush: () => (
    <g>
      <Tube d="M62 80H290" /><rect x="50" y="52" width="62" height="56" rx="8" className={BODY} opacity=".7" /><rect x="112" y="64" width="12" height="32" rx="3" className="fill-warn stroke-warn" />
      <path className={INK} strokeDasharray="4 4" d="M62 74H112M62 86H112" /><Arrow from={[230, 44]} to={[176, 44]} /><Label x="203" y="30">à fond</Label><Good x={81} y={128} />
    </g>
  ),
  filterDoor: ({ close }) => (
    <g>
      <rect x="70" y="18" width="180" height="124" rx="10" className={BODY} /><rect x="116" y="38" width="118" height="84" rx="6" className="fill-base stroke-dark" />
      <path className="fill-none stroke-dark/50" d="M172 44V116M184 44V116M196 44V116M208 44V116M220 44V116" />
      <rect x="86" y="34" width="74" height="92" rx="6" className="fill-elevated stroke-warn" strokeWidth="3" /><path className={HOT} strokeWidth="5" d="M148 72V88" />
      <Arrow from={[close ? 100 : 140, 80]} to={[close ? 140 : 100, 80]} />
    </g>
  ),
  filterSwap: () => (
    <g>
      <rect x="40" y="26" width="116" height="108" rx="10" className={BODY} /><rect x="58" y="44" width="80" height="72" rx="5" className="fill-base stroke-muted" />
      <rect x="196" y="42" width="86" height="76" rx="5" className="fill-warn/15 stroke-warn" strokeWidth="3" />
      {[0, 1, 2].flatMap(r => [0, 1, 2, 3].map(c => <circle key={`${r}${c}`} cx={210 + c * 19} cy={60 + r * 20} r="6" className={HOT} strokeWidth="1.6" />))}
      <Arrow from={[146, 66]} to={[188, 66]} /><Arrow from={[188, 96]} to={[146, 96]} />
    </g>
  ),
  amsOpen: () => (
    <g>
      <path className={DIM} strokeWidth="2.5" d="M58 78C64 30 110 14 160 14S256 30 262 78" />
      <rect x="50" y="78" width="220" height="64" rx="12" className={BODY} />
      {[92, 137, 183, 228].map((x, i) => <g key={x} transform={i === 3 ? 'translate(0 -34)' : ''}><circle cx={x} cy="84" r="20" className={i === 3 ? 'fill-elevated stroke-warn' : BODY} strokeWidth={i === 3 ? 3 : 2} /><circle cx={x} cy="84" r="6" className={i === 3 ? HOT : DIM} /></g>)}
      <Arrow from={[292, 74]} to={[292, 32]} />
    </g>
  ),
  beads: () => (
    <g>
      {[[88, '#F2B33D', true, 'Jaune : sec'], [232, '#5B3A78', false, 'Violet : saturé']].map(([x, color, ok, text]) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <rect x="-50" y="16" width="100" height="86" rx="12" className={BODY} />
          {Array.from({ length: 20 }, (_, i) => <circle key={i} cx={-34 + (i % 5) * 17} cy={33 + Math.floor(i / 5) * 17} r="6.5" fill={color} className="stroke-dark/40" strokeWidth="1" />)}
          <Label x="0" y="126">{text}</Label>{ok ? <Good x={50} y={18} /> : <Bad x={50} y={18} />}
        </g>
      ))}
    </g>
  ),
  bagBack: () => (
    <g>
      <rect x="150" y="30" width="126" height="104" rx="12" className={BODY} /><rect x="166" y="46" width="94" height="72" rx="6" className="fill-base stroke-muted" />
      <path className="fill-none stroke-muted/50" d="M182 46V118M198 46V118M214 46V118M230 46V118M246 46V118M166 64H260M166 82H260M166 100H260" />
      <rect x="28" y="50" width="70" height="64" rx="8" className="fill-warn/15 stroke-warn" strokeWidth="3" />{[44, 62, 80].flatMap(x => [68, 84, 100].map(y => <circle key={`${x}${y}`} cx={x} cy={y} r="5" fill="#F2B33D" className="stroke-none" />))}
      <Arrow from={[108, 82]} to={[142, 82]} />
    </g>
  ),
}

export default function Drawing({ name, ...props }) {
  const Scene = SCENES[name]
  return (
    <svg viewBox="0 0 320 160" className="w-full block" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <Scene {...props} />
    </svg>
  )
}
