// Every module: its content (talk track, key numbers, ...) and its component. The order of the
// NCI children is the hub's order, basics first; each module has its own icon.
// The shell renders the header and presenter panel from `content`.
import type { FunctionComponent } from 'preact';
import type { ModuleContent } from '../../../content/types';
import NciHub from './nci-hub';
import { content as NciHubC } from '../../../ui/modules/nci-hub/content';
import Hci from './hci';
import { content as HciC } from '../../../ui/modules/hci/content';
import ClusterLab from './cluster-lab';
import { content as ClusterLabC } from '../../../ui/modules/cluster-lab/content';
import Datapath from './datapath';
import { content as DatapathC } from '../../../ui/modules/datapath/content';
import Capacity from './capacity';
import { content as CapacityC } from '../../../ui/modules/capacity/content';
import Failures from './failures';
import { content as FailuresC } from '../../../ui/modules/failures/content';
import Lcm from './lcm';
import { content as LcmC } from '../../../ui/modules/lcm/content';
import Network from './network';
import { content as NetworkC } from '../../../ui/modules/network/content';
import Flow from './flow';
import { content as FlowC } from '../../../ui/modules/flow/content';
import Dr from './dr';
import { content as DrC } from '../../../ui/modules/dr/content';
import Snapshots from './snapshots';
import { content as SnapshotsC } from '../../../ui/modules/snapshots/content';
import Security from './security';
import { content as SecurityC } from '../../../ui/modules/security/content';
import Migration from './migration';
import { content as MigrationC } from '../../../ui/modules/migration/content';
import Edge from './edge';
import { content as EdgeC } from '../../../ui/modules/edge/content';
import Central from './central';
import { content as CentralC } from '../../../ui/modules/central/content';
import Ncm from './ncm';
import { content as NcmC } from '../../../ui/modules/ncm/content';
import Nkp from './nkp';
import { content as NkpC } from '../../../ui/modules/nkp/content';
import Datalens from './datalens';
import { content as DatalensC } from '../../../ui/modules/datalens/content';
import Storage from './storage';
import { content as StorageC } from '../../../ui/modules/storage/content';
import Cnaos from './cnaos';
import { content as CnaosC } from '../../../ui/modules/cnaos/content';
import Ndb from './ndb';
import { content as NdbC } from '../../../ui/modules/ndb/content';
import Ai from './ai';
import { content as AiC } from '../../../ui/modules/ai/content';
import Beacon from './beacon';
import { content as BeaconC } from '../../../ui/modules/beacon/content';
import Cloud from './cloud';
import { content as CloudC } from '../../../ui/modules/cloud/content';
import Oem from './oem';
import { content as OemC } from '../../../ui/modules/oem/content';
import Partial from './partial';
import { content as PartialC } from '../../../ui/modules/partial/content';

export interface ModuleDef {
  content: ModuleContent;
  Component: FunctionComponent;
  icon: string;
  /** Parent route for breadcrumbs and Esc ("" = landing). */
  parent: string;
}

export const MODULES: ModuleDef[] = [
  { content: NciHubC, Component: NciHub, icon: 'layers', parent: '' },
  { content: HciC, Component: Hci, icon: 'combine', parent: 'nci' },
  { content: ClusterLabC, Component: ClusterLab, icon: 'server', parent: 'nci' },
  { content: DatapathC, Component: Datapath, icon: 'zap', parent: 'nci' },
  { content: CapacityC, Component: Capacity, icon: 'shield', parent: 'nci' },
  { content: SnapshotsC, Component: Snapshots, icon: 'clone', parent: 'nci' },
  { content: FailuresC, Component: Failures, icon: 'power', parent: 'nci' },
  { content: LcmC, Component: Lcm, icon: 'upgrade', parent: 'nci' },
  { content: NetworkC, Component: Network, icon: 'net', parent: 'nci' },
  { content: FlowC, Component: Flow, icon: 'lock', parent: 'nci' },
  { content: SecurityC, Component: Security, icon: 'key', parent: 'nci' },
  { content: DrC, Component: Dr, icon: 'globe', parent: 'nci' },
  { content: MigrationC, Component: Migration, icon: 'move', parent: 'nci' },
  { content: EdgeC, Component: Edge, icon: 'edge', parent: 'nci' },
  { content: CentralC, Component: Central, icon: 'api', parent: '' },
  { content: NcmC, Component: Ncm, icon: 'gauge', parent: '' },
  { content: NkpC, Component: Nkp, icon: 'k8s', parent: '' },
  { content: DatalensC, Component: Datalens, icon: 'eye', parent: '' },
  { content: StorageC, Component: Storage, icon: 'file', parent: '' },
  { content: CnaosC, Component: Cnaos, icon: 'container', parent: '' },
  { content: NdbC, Component: Ndb, icon: 'db', parent: '' },
  { content: AiC, Component: Ai, icon: 'ai', parent: '' },
  { content: BeaconC, Component: Beacon, icon: 'beacon', parent: '' },
  { content: CloudC, Component: Cloud, icon: 'cloud', parent: '' },
  { content: OemC, Component: Oem, icon: 'oem', parent: '' },
  { content: PartialC, Component: Partial, icon: 'puzzle', parent: '' },
];

/** Old routes that now open another module (Scale-Out vs 3-Tier was folded into Legacy vs Nutanix HCI). */
const ALIASES: Record<string, string> = { 'nci/scale': 'nci/hci' };

export function findModule(path: string): ModuleDef | undefined {
  const p = ALIASES[path] ?? path;
  return MODULES.find((m) => m.content.path === p);
}
