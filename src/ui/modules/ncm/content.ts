import type { ModuleContent } from '../../../content/types';

export const content: ModuleContent = {
  path: 'ncm',
  title: 'Cloud Manager',
  tag: 'Nutanix Central',
  summary:
    'Nutanix Cloud Manager (NCM) adds operations on top of the platform: anomaly detection that learns what normal looks like, self-service provisioning under quotas, cost budgets kept on-premises and security compliance checks.',
  priority: 'P1',
  facts: {
    release: { v: 'NCM 2.1', sub: 'Aug 2026' },
    license: { v: 'NCM Starter to Ultimate', sub: 'Per physical core', tip: 'Self-Service and Cost Governance: Pro. Approvals, scheduling and Security Compliance: Ultimate.' },
  },
  talk: [
    'Four parts: Intelligent Operations (AIOps), Self-Service (formerly Calm), Cost Governance (formerly Beam) and security. From NCM 2.0 the first three run inside Nutanix Central on-premises instead of Prism Central; NCM 2.1 added a smaller 3-node form factor. Security is Security Central, a Nutanix cloud service that is not part of the NCM 2.0 app; the license list calls it Security Compliance.',
    'AIOps learns each VM’s normal range from its history instead of using a fixed threshold. In this picture a 3 a.m. spike is flagged though it stays under a 70% alarm. Each anomaly is recorded as an event; a policy you set turns it into an alert, and a Playbook can act on that alert.',
    'Intelligent Operations also forecasts capacity runway, so purchases are planned rather than reactive: test a what-if plan, see which VMs are idle, oversized or short of resources, and get a recommendation for the nodes to add.',
    'Self-Service: app teams order from a catalog and get VMs or whole apps with no ticket. The quota is checked before anything is created; an approval policy is optional and holds only requests over its limit. If a quota check fails, Prism Central blocks the provisioning action and shows a notification with the violation details and the reason; a smaller size can fit.',
    'Cost Governance turns what the platform costs, people and power included, into rates, and each team into a bill based on what its VMs were given. When dev-test runs hot, the owner gets an alert in time to act. Idle VMs still cost money, so removing them lowers the bill, and Self-Service quota, approval and scheduler policies stop the overspend coming back.',
    'Security Central checks settings, suggests a fix per finding and catches drift. It also draws which VMs talk to each other and suggests a policy, which starts in monitor mode until you enforce it in Prism Central. A small VM in the cluster sends it settings and traffic logs, never the data inside your VMs. Tiers: Starter covers forecasting and right-sizing, Pro adds Cost Governance and Self-Service, Ultimate adds Security Compliance, multi-VM blueprints and approvals.',
  ],
  numbers: [
    { k: 'NCM components', v: 'Intelligent Operations · Self-Service · Cost Governance · Security Central' },
    { k: 'Self-Service & Cost Governance', v: 'From NCM Pro' },
    { k: 'Security Compliance, multi-VM blueprints, approvals', v: 'NCM Ultimate' },
    { k: 'NCM 2.x', v: '2.0 GA Apr 2026 · requires Nutanix Central on-premises' },
    { k: 'Small form factor (NCM 2.1)', v: '3 nodes, about 2,500 VMs' },
    { k: 'Medium form factor (NCM 2.0)', v: 'About 10,000 VMs' },
  ],
  qa: [
    {
      q: 'Does cost data go to a Nutanix cloud service?',
      a: 'Not in NCM 2.x. From NCM 2.0, Cost Governance runs fully on-premises inside your data center, without a separate SaaS application. Older Beam deployments were SaaS, so check which version you are comparing.',
    },
    {
      q: 'Does the security part need the cloud?',
      a: 'Yes. Security Central is a Nutanix cloud service: a small VM in your cluster sends it settings and network traffic logs, not the data inside your VMs. The NCM 2.0 guide says it is not included in the on-premises NCM bundle. For a site with no outside connection, confirm the options with Nutanix. The policies themselves are enforced on your own cluster by Flow Network Security.',
    },
    {
      q: 'Does a budget stop the spending by itself?',
      a: 'Not as far as the published material says. Cost Governance budgets track spend and send overspend alerts, and its recommendations show what to stop or right-size; we found no budget setting that switches resources off. The hard limit is the Self-Service project quota, which caps the CPU, memory and storage a project can deploy, with approval and scheduler policies on NCM Ultimate.',
    },
    {
      q: 'Can it manage our VMware estate too?',
      a: 'NCM 2.x spans multiple Prism Centrals and VMware vCenters, and Intelligent Operations Starter lists ESXi on non-Nutanix infrastructure. Feature coverage differs between AHV and vCenter-managed environments, so map your use cases to the current feature matrix.',
    },
  ],
  next: [
    'With New animations on (key N), start on the Overview tab: one app goes through all four parts. Each part then has its own tab.',
    'On the AIOps tab, pause on the 3 a.m. spike, flagged by the learned band while the fixed 70% alarm stays silent. With New animations on, move the What if slider and watch the runway and the nodes to add change.',
    'On the Self-Service tab, watch a request pass the quota and wait for approval, and one that is too big get blocked before anything is built. With New animations on, pick the size yourself: Small skips approval, Large is blocked.',
    'On the Cost tab, pause on the alert and compare the bill with and without the fix. With New animations on, move the slider: removing five idle VMs is not enough, six is.',
    'On the Security tab, watch findings get fixed and later scans catch what changed. With New animations on, switch the policy between Monitor and Enforce and watch the test VM.',
    'Then open Nutanix Central & Prism Federation to see where NCM 2.x runs.',
  ],
  then: ['central'],
};
