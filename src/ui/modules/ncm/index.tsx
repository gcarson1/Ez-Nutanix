// Nutanix Cloud Manager (NCM): an overview, then one tab per part. Each tab is one story with at most one
// choice; the numbers live in src/engine/ncm.ts.
import { useEnum } from '../../../state/route';
import { Tabs } from '../../components/show';
import { Cost } from './cost';
import { Security } from './fence';
import { Overview } from './front';
import { AiOps } from './ops';
import { SelfService } from './order';

type TabId = 'ov' | 'ai' | 'ss' | 'cost' | 'sec';
const TABS: { id: TabId; label: string }[] = [
  { id: 'ov', label: 'Overview' },
  { id: 'ai', label: 'AIOps' },
  { id: 'ss', label: 'Self-Service' },
  { id: 'cost', label: 'Cost' },
  { id: 'sec', label: 'Security' },
];

export default function Ncm() {
  const [tab, setTab] = useEnum<TabId>('tab', 'ov', TABS.map((x) => x.id));
  return (
    <Tabs label="Cloud Manager areas" value={tab} tabs={TABS} onChange={setTab}>
      {tab === 'ov' && <Overview />}
      {tab === 'ai' && <AiOps />}
      {tab === 'ss' && <SelfService />}
      {tab === 'cost' && <Cost />}
      {tab === 'sec' && <Security />}
    </Tabs>
  );
}
