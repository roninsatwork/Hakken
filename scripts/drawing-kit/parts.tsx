// The drawing kit's parts catalogue (docs/plans/active/design-drift-plan.md, D2).
//
// Every part here is the real component, rendered to plain HTML, so a drawing
// copies the markup the app draws — its class names, icons and words — and
// never a description of it. `npm run drawing-kit` bundles this file with the
// stand-ins in ./stubs (no database, no router) and writes parts.html.
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ArrowUpRight, Globe, ListChecks, Pencil, Plus, Search, Target, TextSearch, Trash2 } from "lucide-react";
import { CHART_ENGAGEMENT_NONE, CHART_ENGAGEMENT_RAMP, CHART_SERIES_AMBER, CHART_SERIES_BLUE, CHART_SERIES_ORANGE, CHART_SERIES_TEAL, CHART_SERIES_VIOLET } from "@/src/ui/components/charts/chartPalette";
import { ToastProvider } from "@/src/context/ToastContext";
import { UIProvider } from "@/src/context/UIContext";
import Header from "@/src/ui/components/layout/Header";
import { NavItem, SubNavItem } from "@/src/ui/components/layout/SidebarNavigation";
import { UserNavTree } from "@/src/ui/components/layout/SidebarNavTrees";
import { SectionMenu } from "@/src/app/(dashboard)/app/_components/SectionMenu";
import { IntentLabel, PageLinkCell, PositionCell, RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { SiteMark } from "@/src/app/(dashboard)/app/sites/_components/SiteMark";
import { SITE_SERIES_COLOURS, SitePieChart } from "@/src/ui/components/charts/SiteCharts";
import { YearBars } from "@/src/app/(dashboard)/app/sites/_components/YearBars";
import { YearChart, lastTwelveMonths } from "@/src/app/(dashboard)/app/sites/_components/YearChart";
import { Button } from "@/src/ui/components/screens/Button";
import { AgainstBars } from "@/src/ui/components/screens/AgainstBars";
import { Change } from "@/src/ui/components/screens/Change";
import { ChangeBars } from "@/src/ui/components/screens/ChangeBars";
import { ChannelMap } from "@/src/ui/components/screens/ChannelMap";
import { ConversionsMap } from "@/src/ui/components/screens/ConversionsMap";
import { ConversionsByKindChart } from "@/src/ui/components/screens/ConversionsByKindChart";
import { ConversionsOverTimeChart } from "@/src/ui/components/screens/ConversionsOverTimeChart";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { Checkbox } from "@/src/ui/components/screens/Checkbox";
import { LiveDot } from "@/src/ui/components/screens/LiveDot";
import { MinuteBars } from "@/src/ui/components/screens/MinuteBars";
import { DataTable, type DataTableColumn } from "@/src/ui/components/screens/DataTable";
import { DownloadButton } from "@/src/ui/components/screens/DownloadButton";
import { Field } from "@/src/ui/components/screens/Field";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { SeesBubble } from "@/src/ui/components/screens/HakkenSees";
import { SeesEye } from "@/src/ui/components/screens/HakkenSeesEye";
import { DatesMenu } from "@/src/ui/components/screens/DatesMenu";
import { Meter } from "@/src/ui/components/screens/Meter";
import { Ring } from "@/src/ui/components/screens/Ring";
import { FromToGrid } from "@/src/ui/components/screens/FromToGrid";
import { RankRows } from "@/src/ui/components/screens/RankRows";
import { ReachRings } from "@/src/ui/components/screens/ReachRings";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader, PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { PageFlowChart } from "@/src/ui/components/screens/PageFlowChart";
import { StepFlowChart } from "@/src/ui/components/screens/StepFlowChart";
import { HundredGrid } from "@/src/ui/components/screens/HundredGrid";
import { HundredStrips, stripColour } from "@/src/ui/components/screens/HundredStrips";
import { MirrorBars } from "@/src/ui/components/screens/MirrorBars";
import { ShiftLines } from "@/src/ui/components/screens/ShiftLines";
import { GainLossCard } from "@/src/ui/components/screens/GainLossCard";
import { TickActions, TickCount } from "@/src/ui/components/screens/TableTicks";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldHint, FieldLabel, SegmentedChoice, SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { ChartReadoutTable } from "@/src/ui/components/charts/ChartReadoutTable";
import { RowIconButton } from "@/src/ui/components/screens/Table";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TitleSwitch } from "@/src/ui/components/screens/TitleSwitch";

const noop = () => {};

type Part = { id: string; name: string; source: string; use: string; render: () => ReactNode };

type KeywordRow = { keyword: string; intent: string; volume: number; position: number | null; page: string };
const ROWS: KeywordRow[] = [
  { keyword: "web design agency", intent: "BUYING", volume: 3600, position: 18, page: "/custom-web-design-agency/" },
  { keyword: "how much does a web design agency charge", intent: "RESEARCHING", volume: 320, position: null, page: "" },
  { keyword: "web design agency surrey", intent: "BUYING", volume: 210, position: 2, page: "/web-design-surrey/" },
];
const COLUMNS: DataTableColumn<KeywordRow>[] = [
  { key: "keyword", header: "Keyword", sortable: true, cell: (row) => <RecordLinkCell href="#">{row.keyword}</RecordLinkCell> },
  { key: "intent", header: "Intent", sortable: true, cell: (row) => <IntentLabel intent={row.intent} /> },
  { key: "position", header: "Position", sortable: true, align: "right", cell: (row) => <PositionCell position={row.position} /> },
  { key: "volume", header: "Volume", sortable: true, align: "right", cell: (row) => <span className="font-mono text-[12px] tabular-nums">{row.volume.toLocaleString("en-GB")}</span> },
  { key: "page", header: "Page", cell: (row) => (row.page ? <PageLinkCell href="#" page={row.page} /> : <NoFigure />) },
  { key: "actions", header: "", cell: () => <RowIconButton label="Take it off this list" onClick={noop}><Trash2 className="h-4 w-4" /></RowIconButton> },
];

const PARTS: Part[] = [
  {
    id: "shell-sidebar",
    name: "Sidebar — the client's menu",
    source: "src/ui/components/layout/SidebarNavTrees.tsx (UserNavTree), SidebarNavigation.tsx",
    use: "The real menu, Visibility open on Websites. Copy it whole; a new item under Visibility is a SubNavItem (below).",
    render: () => (
      <aside className="w-[240px] bg-sidebar border-r border-border-dim/50 flex flex-col shadow-2xl">
        <div className="flex-1 flex flex-col pt-6 pb-8 px-4 gap-6">
          <section>
            <div className="mb-3 px-3"><span className="text-[11px] font-mono tracking-[0.15em] text-muted uppercase">Main navigation</span></div>
            <nav>
              <UserNavTree activeItem="Sites" setActiveItem={noop} openSections={{ sites: true }} toggleSection={noop} isSuperAdmin={false} hasCapability={() => false} user={undefined} />
            </nav>
          </section>
        </div>
      </aside>
    ),
  },
  {
    id: "shell-subnav",
    name: "Sidebar sub-item, current and not",
    source: "src/ui/components/layout/SidebarNavigation.tsx (SubNavItem, NavItem)",
    use: "A page under a menu section. The current one wears the pill.",
    render: () => (
      <div className="w-[240px] bg-sidebar p-4 flex flex-col gap-0.5">
        <NavItem icon={Globe} label="Visibility" isActive hasChildren isOpen onToggle={noop} onClick={noop}>
          <SubNavItem label="Websites" href="#" isActive={false} onClick={noop} />
          <SubNavItem label="Keyword research" href="#" isActive onClick={noop} />
        </NavItem>
      </div>
    ),
  },
  {
    id: "shell-header",
    name: "Top bar",
    source: "src/ui/components/layout/Header.tsx",
    use: "Across the top of every page, inside the page's p-8 column.",
    render: () => <div className="p-8 pb-0"><Header /></div>,
  },
  {
    id: "page-header",
    name: "Page header — a top-level page (ruled)",
    source: "src/ui/components/screens/PageHeader.tsx (PageHeader divider)",
    use: "A page opened from the sidebar. The icon is the brand colour, h-6 w-6.",
    render: () => <PageHeader divider icon={<TextSearch className="h-6 w-6 text-brand" />} title="Keyword research" description="Look up any search people make on Google." action={<PagePrimaryAction icon={<Plus className="h-4 w-4" />} onClick={noop}>New list</PagePrimaryAction>} />,
  },
  {
    id: "page-header-section",
    name: "Page header — a page inside a section (no rule)",
    source: "src/ui/components/screens/PageHeader.tsx (PageHeader)",
    use: "A tab's or section menu page's own title: the record header above already drew the rule.",
    render: () => <PageHeader icon={<ListChecks className="h-6 w-6 text-brand" />} title="Keyword ideas" description="Searches with every word of the keyword in them." />,
  },
  {
    id: "detail-header",
    name: "Record header",
    source: "src/ui/components/screens/PageHeader.tsx (DetailHeader)",
    use: "A record's page (a website, a keyword, a list): back row, title, what it is, status labels, its controls.",
    render: () => (
      <DetailHeader
        back={{ label: "Keyword research", href: "#" }}
        icon={<TextSearch className="h-6 w-6 text-brand" />}
        title="web design agency"
        description="Looked up in the United Kingdom · Measured against example.co.uk"
        pills={<StatusLabel tone="success">Looked up 01/10/2026, 09:14</StatusLabel>}
        action={<Select value="30" onChange={noop} className="w-[160px]"><option value="30">Last 30 days</option></Select>}
      />
    ),
  },
  {
    id: "record-header-compact",
    name: "Website header — the standard one, the name is the switch",
    source: "src/ui/components/screens/PageHeader.tsx (DetailHeader layout=\"compact\"), TitleSwitch.tsx",
    use: "Every section that opens a website (2026-10-30): the name on its own row, then \"Updated …\" on the left and the page's filters on the right. No property line, no figures-to line; the eye is in the top bar. With more than one website the title opens the list.",
    render: () => (
      <DetailHeader
        layout="compact"
        back={{ label: "Back to Google Analytics", href: "#" }}
        icon={<SiteMark host="kordatacle.com" owned />}
        title={<TitleSwitch label="kordatacle.com" aria-label="Choose a website" value="1" onChange={noop}><option value="1">kordatacle.com</option></TitleSwitch>}
        pills={<StatusLabel tone="success">Updated 30/10/2026, 05:40:41</StatusLabel>}
        action={
          <div className="flex flex-wrap items-end gap-3">
            <Select aria-label="Country" value="gb" onChange={noop}><option value="gb">United Kingdom</option></Select>
            <Select aria-label="Device" value="all" onChange={noop}><option value="all">Every device</option></Select>
            <Select aria-label="Dates" value="30" onChange={noop}><option value="30">Last 30 days</option></Select>
            <Select aria-label="Chart step" value="day" onChange={noop}><option value="day">Daily</option></Select>
          </div>
        }
      />
    ),
  },
  {
    id: "section-menu",
    name: "Section menu",
    source: "src/app/(dashboard)/app/_components/SectionMenu.tsx",
    use: "The left menu of a record's pages, in the 240px column beside the content.",
    render: () => (
      <div className="w-[240px]">
        <SectionMenu
          label="This keyword"
          jump={{ label: "Look up another keyword", placeholder: "Look up another keyword…" }}
          groups={[
            { id: "keyword", label: "This keyword", items: [{ id: "overview", label: "Overview", href: "#" }, { id: "results", label: "Google's results", href: "#", count: "10" }, { id: "ai", label: "What the AI says", href: "#", count: "1/4" }] },
            { id: "ideas", label: "Ideas", items: [{ id: "terms", label: "Terms match", href: "#", count: "1,000" }, { id: "questions", label: "Questions", href: "#", count: "86" }] },
          ]}
          currentId="overview"
          openAtFirst={["keyword", "ideas"]}
        />
      </div>
    ),
  },
  {
    id: "record-layout",
    name: "Record layout — menu beside content",
    source: "src/app/(dashboard)/app/sites/[siteId]/layout.tsx",
    use: "The grid every record page uses: the section menu, then the page's content.",
    render: () => (
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-4 lg:self-start"><div className="text-[12px] text-muted">Section menu</div></aside>
        <section className="flex min-w-0 flex-col gap-3"><div className="text-[12px] text-muted">The page</div></section>
      </div>
    ),
  },
  {
    id: "figures",
    name: "Figures — the headline numbers",
    source: "src/ui/components/screens/Figure.tsx (Figure, FigureRow), Change.tsx",
    use: "Four across. With href the box opens its records and says so with an arrow; emphasis for the one the eye lands on first.",
    render: () => (
      <FigureRow>
        <Figure label="Searches a month" value="3,600" detail={<span className="text-secondary">United Kingdom · CPC $6.20</span>} />
        <Figure label="Keywords" value="793" detail={<Change by={-3} />} href="#" />
        <Figure label="That you don't" value="2,310" detail={<span className="text-secondary">Listed below</span>} />
        <Figure label="Difficulty" value="64" detail={<Meter value={0.64} size="md" />} />
      </FigureRow>
    ),
  },
  {
    id: "chart-card",
    name: "Chart card",
    source: "src/ui/components/screens/ChartCard.tsx",
    use: "One chart: title, hint, the chart, its download top right. Series colours only from chartPalette.ts (first: #f97316).",
    render: () => (
      <ChartCard title="Searches a month in the United Kingdom" hint="The last 24 months, from Google Ads." exportName="searches-a-month" csv={() => ""}>
        <div className="h-[200px] rounded-lg border border-dashed border-border-dim" />
      </ChartCard>
    ),
  },
  {
    id: "year-chart",
    name: "Year chart — the last 12 months as lines",
    source: "src/app/(dashboard)/app/sites/_components/YearChart.tsx (YearChart, lastTwelveMonths)",
    use: "The last 12 months whatever the dates say, a point a month (visibility-overview-way-1-plan-2026-11-28.md). A Lines menu (Your website, Tracked websites, Years) and a Show tick list, never tick boxes.",
    render: () => (
      <YearChart
        title="Performance"
        exportName="site-performance"
        host="example.co.uk"
        months={lastTwelveMonths("2026-11-28")}
        measures={[{ key: "visits", name: "Estimated visits" }, { key: "keywords", name: "Keywords" }]}
        opening={["visits", "keywords"]}
        own={() => null}
        years={() => null}
      />
    ),
  },
  {
    id: "year-bars",
    name: "Year bars — a stacked bar a month",
    source: "src/app/(dashboard)/app/sites/_components/YearBars.tsx",
    use: "The last 12 months whatever the dates say, each bar split into parts picked in a tick list (Organic positions' Positions).",
    render: () => (
      <YearBars
        title="Organic positions"
        hint="Where your keywords sit in Google, month by month."
        exportName="site-positions"
        months={lastTwelveMonths("2026-11-28")}
        pick="Positions"
        parts={[{ key: "p01_03", name: "1–3", colour: SITE_SERIES_COLOURS[0] }, { key: "p04_10", name: "4–10", colour: SITE_SERIES_COLOURS[1] }]}
        value={() => null}
      />
    ),
  },
  {
    id: "pie-chart",
    name: "Pie — shares at a glance",
    source: "src/ui/components/charts/SiteCharts.tsx (SitePieChart)",
    use: "A ring of shares and, beside it, each slice's name, figure and share. Slices in the series colours; every other in the comparator grey.",
    render: () => (
      <SitePieChart
        slices={[
          { key: "m", name: "Mobile", value: 18614, colour: SITE_SERIES_COLOURS[0] },
          { key: "d", name: "Desktop", value: 17580, colour: SITE_SERIES_COLOURS[1] },
          { key: "t", name: "Tablet", value: 1046, colour: SITE_SERIES_COLOURS[2] },
        ]}
      />
    ),
  },
  {
    id: "notice",
    name: "Notice — an explanation box",
    source: "src/ui/components/screens/Notice.tsx",
    use: "A line or two above a list or in a panel; warning when something needs attention.",
    render: () => (
      <div className="flex flex-col gap-3">
        <Notice action={<Button variant="quiet" onClick={noop}>Ask again</Button>}>Asked 01/10/2026, about $0.40 for the four assistants.</Notice>
        <Notice tone="warning">This website has not been checked yet.</Notice>
      </div>
    ),
  },
  {
    id: "settings-card",
    name: "Settings card, fields and choices",
    source: "src/ui/components/screens/SettingsCard.tsx, Field.tsx, Select.tsx, Checkbox.tsx",
    use: "A form's card: label, field, hint; a dropdown; a view switch; a tick box.",
    render: () => (
      <SettingsCard title="Look up">
        <Field label="Keywords" placeholder="web design agency" hint="One per line." />
        <FieldLabel htmlFor="country">Country</FieldLabel>
        <Select id="country" value="uk" onChange={noop} className="w-[260px]"><option value="uk">United Kingdom (home)</option></Select>
        <FieldHint>About 1 cent a country.</FieldHint>
        <SegmentedChoice label="Kind of idea" value="terms" onChange={noop} size="compact" options={[{ value: "terms", label: "Terms match" }, { value: "questions", label: "Questions" }, { value: "also", label: "Also rank for" }]} />
        <Checkbox label="Track this keyword" checked onChange={noop} />
      </SettingsCard>
    ),
  },
  {
    id: "buttons",
    name: "Buttons",
    source: "src/ui/components/screens/Button.tsx, PageHeader.tsx (PagePrimaryAction), DownloadButton.tsx, Table.tsx (RowIconButton)",
    use: "One primary (white) action a page; the rest quiet. Row actions are icons with their label as tooltip.",
    render: () => (
      <div className="flex flex-wrap items-center gap-3">
        <PagePrimaryAction icon={<Search className="h-4 w-4" />} onClick={noop}>Look up</PagePrimaryAction>
        <Button variant="quiet" onClick={noop}>Look up again</Button>
        <Button variant="ghost" onClick={noop}>Cancel</Button>
        <DownloadButton label="Download CSV" busyLabel="Making the file…" onClick={noop} />
        <RowIconButton label="Rename this list" onClick={noop}><Pencil className="h-4 w-4" /></RowIconButton>
        <RowIconButton label="Delete this list" onClick={noop} tone="danger"><Trash2 className="h-4 w-4" /></RowIconButton>
      </div>
    ),
  },
  {
    id: "filter-chips",
    name: "Filters beside a search box",
    source: "src/ui/components/screens/Select.tsx (chip), TickSelect.tsx, Table.tsx (SearchBar)",
    use: "Grey, never the brand colour. A chosen filter dims its label and names its choice. TickSelect is the same chip opening tick boxes, for any mix (a chart's conversions and channels).",
    render: () => (
      <div className="flex flex-wrap items-center gap-3">
        <Select value="" onChange={noop} chip={{ label: "Intent" }}><option value="">Every intent</option></Select>
        <Select value="hard" onChange={noop} chip={{ label: "Difficulty", choice: "Hard, 50 and over" }}><option value="hard">Hard, 50 and over</option></Select>
        <TickSelect label="Channels" everyWord="Every channel" choices={[{ key: "o", label: "Organic Search" }, { key: "p", label: "Paid Search" }, { key: "a", label: "AI assistants" }]} ticked={["o", "p"]} onChange={noop} />
      </div>
    ),
  },
  {
    id: "page-map",
    name: "A map of pages, and its menus",
    source: "src/ui/components/screens/PageMap.tsx (boxes from SiteTreemap), its menus from ExplorerToolbar in ChartExplorer.tsx",
    use: "Each box a page, the bigger the more it had. Orange went up and grey went down, deeper for a bigger move, with the arrow saying it too: \"▲ 492 · 9,665 views\". The box under the mouse lights up with an outline and the rest step back; its figures follow the mouse. Boxes need a real chart: render PageMap in jsdom, as board Way 6 does (docs/plans/assets/all-pages-way-6/Way6.dc.html).",
    render: () => (
      <div className="flex flex-wrap items-center gap-2">
        <Select value="views" onChange={noop} chip={{ label: "Count", choice: "Views", changed: false }}><option value="views">Views</option></Select>
        <Select value="left" onChange={noop} chip={{ label: "Classification", choice: "All but search and basket", changed: false }}><option value="left">All but search and basket</option></Select>
        <Select value="views" onChange={noop} chip={{ label: "Colour shows", choice: "Views", changed: false }}><option value="views">Views</option></Select>
      </div>
    ),
  },
  {
    id: "days-chart",
    name: "A chart of days, and its menus",
    source: "src/ui/components/screens/DaysChart.tsx (the card and line from ChartExplorer), its menus from ExplorerToolbar",
    use: "Figures over time on real dates, by the day, week or month the page's Step says, with the dates before as a dashed grey line and Up or down under it. Visits, All pages, Funnel and Campaigns each draw theirs on it. A line needs a real chart: render DaysChart in a board, as drawing-boards-real-charts says. Never draw one by hand.",
    render: () => (
      <div className="flex flex-wrap items-center gap-2">
        <Select value="visits" onChange={noop} chip={{ label: "Show", choice: "Visits", changed: false }}><option value="visits">Visits</option></Select>
        <Select value="before" onChange={noop} chip={{ label: "Compare with", choice: "September", changed: false }}><option value="before">September</option></Select>
      </div>
    ),
  },
  {
    id: "bars-card",
    name: "Named things as bars, and their menus",
    source: "src/ui/components/screens/BarsCard.tsx (the card and bars from ChartExplorer), its menus from ExplorerToolbar",
    use: "Named things as bars along, each saying its figure, with a hover naming every series even if it's empty. Visits' who, a page's who looks and its visitors, and both of Products' charts draw theirs on it. Render BarsCard in a board. Never draw one by hand.",
    render: () => (
      <div className="flex flex-wrap items-center gap-2">
        <Select value="device" onChange={noop} chip={{ label: "Show", choice: "Device", changed: false }}><option value="device">Device</option></Select>
      </div>
    ),
  },
  {
    id: "map-card",
    name: "A map in its card",
    source: "src/ui/components/screens/MapCard.tsx, holding PageMap or SiteTreemap",
    use: "A map's card: its title and hint, its menus, the boxes, and a line under them saying what's left out. All pages' map, Visits' map of page groups and Campaigns' map all take it. Words stand in place of the boxes when there's nothing to show. The menus and boxes are the parts above.",
    render: () => (
      <div className="flex flex-wrap items-center gap-2">
        <Select value="visits" onChange={noop} chip={{ label: "Count", choice: "Visits", changed: false }}><option value="visits">Visits</option></Select>
      </div>
    ),
  },
  {
    id: "live-dot",
    name: "A live dot",
    source: "src/ui/components/screens/LiveDot.tsx",
    use: "This figure is live. In a figure's mark, or before a line of words that say so.",
    render: () => <span className="flex items-center gap-2 text-[12px] text-secondary"><LiveDot />Updates every minute while this page is open.</span>,
  },
  {
    id: "minute-bars",
    name: "One bar for each step, the newest lit",
    source: "src/ui/components/screens/MinuteBars.tsx",
    use: "A short run of recent figures. Each bar says its figure, and the bars slide along as a new step comes in.",
    render: () => <MinuteBars name="People each minute" measure={() => "People"} bars={[2, 1, 3, 4, 2, 1, 2, 5, 4, 2].map((value, at, all) => ({ key: at, value, label: at === all.length - 1 ? "Now" : `${all.length - 1 - at} min ago` }))} />,
  },
  {
    id: "against-bars",
    name: "A bar for now and a mark for what's usual",
    source: "src/ui/components/screens/AgainstBars.tsx",
    use: "Any figure against a usual or a target, each row on its own scale, so very different figures can sit together.",
    render: () => <AgainstBars nowKey="The last half hour" usualKey="Usual" rows={[{ key: "people", label: "People", now: 26, usual: 21, nowWord: "26", usualWord: "About 21 in a usual half hour", moved: <Change by={24} format={(value) => `${Math.abs(value)}%`} />, readout: [] }, { key: "views", label: "Views", now: 92, usual: 103, nowWord: "92", usualWord: "About 103 in a usual half hour", moved: <Change by={-11} format={(value) => `${Math.abs(value)}%`} />, readout: [] }]} />,
  },
  {
    id: "dot-groups",
    name: "Dots in four named groups, and their menu",
    source: "src/ui/components/screens/DotGroups.tsx (dots from SiteScatterChart, scale=\"tight\"), its menu from ExplorerToolbar",
    use: "Each dot a page. The further right, the more of one figure; the higher, the more of the other. Four groups named in the key, and a few dots naming themselves, which stay out of the key. Dots need a real chart: render DotGroups in jsdom, as board Way 4 does.",
    render: () => (
      <div className="flex flex-wrap items-center gap-2">
        <Select value="basket" onChange={noop} chip={{ label: "Show", choice: "Added to basket", changed: false }}><option value="basket">Added to basket</option></Select>
      </div>
    ),
  },
  {
    id: "rank-rows",
    name: "Rank rows — where each website ranks, a row per keyword",
    source: "src/ui/components/screens/RankRows.tsx",
    use: "A dot per website at its position on Google, 1 on the left. Yours orange, larger and in front; tracked websites in RIVAL_COLOURS. Pointing at a dot shows the website, its position and its page. A row with an href opens its keyword's page.",
    render: () => (
      <RankRows
        heading="Keyword"
        label="Where each website ranks"
        hover={{ position: "Position", page: "Page" }}
        rows={[
          { key: "ai agency", label: "ai agency", href: "#", dots: [{ key: "a", name: "agency-one.co.uk", position: 2, colour: CHART_SERIES_BLUE, page: "agency-one.co.uk/ai-agency/" }, { key: "b", name: "agency-two.com", position: 4, colour: CHART_SERIES_VIOLET }, { key: "you", name: "example.co.uk", position: 9, colour: CHART_SERIES_ORANGE, page: "/ai-agency/", yours: true }] },
          { key: "ai agency london", label: "ai agency london", href: "#", dots: [{ key: "a", name: "agency-one.co.uk", position: 3, colour: CHART_SERIES_BLUE }, { key: "you", name: "example.co.uk", position: 12, colour: CHART_SERIES_ORANGE, yours: true }] },
        ]}
      />
    ),
  },
  {
    id: "reach-rings",
    name: "Reach rings — how many clicks away a page's other pages are",
    source: "src/ui/components/screens/ReachRings.tsx",
    use: "The page in the middle, orange, with a ring for 1, 2 and 3 clicks. A dot a page: blue for the pages that link to it, grey for the rest. Pointing at a dot shows its clicks and the words it links with. A dot opens its page.",
    render: () => (
      <ReachRings
        centre={{ name: "/ai-agency/", figures: [{ value: "19th of 142", label: "Centrality" }] }}
        dots={[{ key: "a", name: "/ai-consultancy/", ring: 1, href: "#", words: "Automations" }, { key: "b", name: "/seo-agency/", ring: 1, href: "#", words: "AI tools" }, { key: "c", name: "/", ring: 2, href: "#" }, { key: "d", name: "/hub/ai-tools/", ring: 3, href: "#" }]}
        ringName={(ring) => (ring === 1 ? "1 click" : `${ring} clicks`)}
        label="The pages 1, 2 and 3 clicks away from /ai-agency/"
        hover={{ clicks: (ring) => (ring === 1 ? "Click to /ai-agency/" : "Clicks to /ai-agency/"), words: "The words it links with" }}
      />
    ),
  },
  {
    id: "chart-toolbar",
    name: "A configurable chart's toolbar",
    source: "src/ui/components/screens/ChartExplorer.tsx (Select chips and TickSelects, changed={false})",
    use: "Every chip looks the same whatever is picked — no grey state; the words say the choice. Tick boxes open with Select all and Deselect all. Configurable Charts in screen-kit.md.",
    render: () => (
      <div className="flex flex-wrap items-center gap-2">
        <Select value="conversions" onChange={noop} chip={{ label: "Show", choice: "Conversions", changed: false }}><option value="conversions">Conversions</option></Select>
        <TickSelect label="Conversions" everyWord="Every one" choices={[{ key: "p", label: "Prospectus form" }, { key: "v", label: "Book a visit" }]} ticked={["p", "v"]} onChange={noop} changed={false} />
        <TickSelect label="Channels" everyWord="Every channel" choices={[{ key: "o", label: "Organic Search" }, { key: "p", label: "Paid Search" }, { key: "d", label: "Direct" }, { key: "r", label: "Referral" }, { key: "a", label: "AI assistants" }]} ticked={["o", "p", "d", "r"]} onChange={noop} changed={false} />
        <Select value="channel" onChange={noop} chip={{ label: "Lines", choice: "A line per channel", changed: false }}><option value="channel">A line per channel</option></Select>
        <Select value="none" onChange={noop} chip={{ label: "Against", choice: "Nothing", changed: false }}><option value="none">Nothing</option></Select>
      </div>
    ),
  },
  {
    id: "chart-readout",
    name: "A chart's hover as a small table",
    source: "src/ui/components/charts/ChartReadoutTable.tsx",
    use: "A row for every line, noughts shown, and their total; the figure the chart is about on its band with an icon; the drawn column marked; 13px throughout. 0 is none, – is nothing to divide.",
    render: () => (
      <ChartReadoutTable
        heading="21 Sept – 27 Sept"
        columns={[
          { key: "visits", label: "Visits" },
          { key: "conversions", label: "Conversions", tone: "band", drawn: true, icon: <Target aria-hidden className="h-3.5 w-3.5 shrink-0" /> },
          { key: "one", label: "For one", tone: "quiet" },
        ]}
        rows={[
          { key: "o", name: "Organic Search", colour: CHART_SERIES_ORANGE, cells: { visits: { text: "456" }, conversions: { text: "14" }, one: { text: "33" } } },
          { key: "p", name: "Paid Search", colour: CHART_SERIES_BLUE, cells: { visits: { text: "187" }, conversions: { text: "4" }, one: { text: "47" } } },
          { key: "r", name: "Referral", colour: CHART_SERIES_TEAL, cells: { visits: { text: "29" }, conversions: { text: "0", quiet: true }, one: { text: "–", quiet: true } } },
        ]}
        total={{ visits: { text: "672" }, conversions: { text: "18" }, one: { text: "37" } }}
      />
    ),
  },
  {
    id: "labels",
    name: "Status labels, tag labels, changes",
    source: "src/ui/components/screens/StatusLabel.tsx, TagLabel.tsx, Change.tsx, NoFigure.tsx, Meter.tsx",
    use: "A status: line icon in its colour, then words — never a pill. A kind: grey words. A move: ▲/▼ with its number.",
    render: () => (
      <div className="flex flex-wrap items-center gap-5">
        <StatusLabel tone="success">Already winning</StatusLabel>
        <StatusLabel tone="warning">Improve your page</StatusLabel>
        <StatusLabel tone="info">Worth a new page</StatusLabel>
        <StatusLabel tone="danger">Failed</StatusLabel>
        <StatusLabel tone="neutral">Too hard for now</StatusLabel>
        <TagLabel>Commercial</TagLabel>
        <Change by={12} />
        <Change by={-3} />
        <Change by={0} same />
        <NoFigure />
        <Meter value={0.64} />
        {/* A collection's progress: back, then out and waiting for answers (collection-progress-plan.md). */}
        <Meter value={0.57} then={0.15} />
      </div>
    ),
  },
  {
    id: "meter-parts",
    name: "Meter in parts — a whole split side by side",
    source: "src/ui/components/screens/Meter.tsx (parts)",
    use: "A whole split into its parts, each in its own colour with a hair between them, a part with no colour left as the track. Thin under a figure (Position bands' page one), tall on its own in a chart card (the Overview's branded and other searches). Every part answers the mouse with the page's readout: parts come with lit and bind.",
    render: () => (
      <div className="flex flex-col gap-5">
        <Meter size="md" parts={[{ key: "top", share: 0.2, colour: CHART_SERIES_ORANGE }, { key: "rest", share: 0.8, colour: CHART_SERIES_BLUE }]} lit={null} bind={() => ({})} />
        <Meter size="lg" parts={[{ key: "branded", share: 0.35, colour: CHART_SERIES_ORANGE }, { key: "buying", share: 0.3, colour: CHART_SERIES_BLUE }, { key: "researching", share: 0.2, colour: CHART_SERIES_VIOLET }, { key: "outside", share: 0.15 }]} lit={null} bind={() => ({})} />
      </div>
    ),
  },
  {
    id: "ring",
    name: "Ring — a score out of a whole",
    source: "src/ui/components/screens/Ring.tsx",
    use: "Under the figure that says the number, filled clockwise from the top in a palette colour: the Overview's Website strength and Home page strength, out of 1,000. Pointing at it shows its figure in the app's readout.",
    render: () => (
      <div className="flex gap-8">
        <Figure framed={false} label="Website strength" value="300" detail="of 1,000" foot={<Ring value={0.3} colour={CHART_SERIES_VIOLET} label="Website strength: 300 of 1,000" readout={{ heading: "Website strength", rows: [{ value: "300", label: "of 1,000" }] }} />} />
        <Figure framed={false} label="Home page strength" value="411" detail="of 1,000" foot={<Ring value={0.411} colour={CHART_SERIES_TEAL} label="Home page strength: 411 of 1,000" readout={{ heading: "Home page strength", rows: [{ value: "411", label: "of 1,000" }] }} />} />
      </div>
    ),
  },
  {
    id: "from-to-grid",
    name: "FromToGrid — what moved where",
    source: "src/ui/components/screens/FromToGrid.tsx",
    use: "Where things were down the side, where they went along the top; each count a square at full strength in its move's colour, opening its records; what stayed a plain number; the key names each colour in words. Pointing at a count outlines it, steps the rest back, lights its row's and column's names and opens its readout below the mouse. Position bands' moves and a topic's Who covers each subtopic.",
    render: () => {
      const bands = ["1–3", "4–10", "11–20"];
      const moves: Record<string, number> = { "Not ranking.1–3": 2, "Not ranking.4–10": 30, "1–3.4–10": 5, "4–10.1–3": 4, "11–20.4–10": 5, "4–10.11–20": 0 };
      const stayed: Record<string, number> = { "1–3": 47, "4–10": 162, "11–20": 114 };
      return (
        <FromToGrid
          rows={["Not ranking", ...bands].map((band) => ({ key: band, label: `from ${band}` }))}
          columns={bands.map((band) => ({ key: band, label: `to ${band}` }))}
          cell={(from, to) => {
            if (from === to) return { count: stayed[to], text: String(stayed[to]), label: `${stayed[to]} searches stayed in ${to}` };
            const count = moves[`${from}.${to}`] ?? 0;
            const colour = from === "Not ranking" ? CHART_SERIES_BLUE : bands.indexOf(from) > bands.indexOf(to) ? CHART_SERIES_TEAL : CHART_SERIES_AMBER;
            return { count, text: String(count), colour, href: "#", label: `${count} searches from ${from} to ${to}` };
          }}
          readout={(from) => (
            <ChartReadoutTable
              heading={`From ${from}`}
              columns={[{ key: "searches", label: "Searches", tone: "band" }]}
              rows={bands.map((to) => {
                const count = from === to ? stayed[to] : moves[`${from}.${to}`] ?? 0;
                const colour = from === to ? undefined : from === "Not ranking" ? CHART_SERIES_BLUE : bands.indexOf(from) > bands.indexOf(to) ? CHART_SERIES_TEAL : CHART_SERIES_AMBER;
                return { key: to, name: from === to ? `Stayed in ${to}` : `To ${to}`, colour, cells: { searches: { text: String(count), quiet: count === 0 } } };
              })}
            />
          )}
          legend={[
            { key: "up", label: "Moved up a band", colour: CHART_SERIES_TEAL },
            { key: "down", label: "Moved down a band", colour: CHART_SERIES_AMBER },
            { key: "new", label: "Newly ranking", colour: CHART_SERIES_BLUE },
            { key: "stayed", label: "Stayed" },
          ]}
        />
      );
    },
  },
  {
    id: "change-bars",
    name: "ChangeBars — what gained and what lost",
    source: "src/ui/components/screens/ChangeBars.tsx",
    use: "Two columns either side of a centre line: gains run right in orange with their words to the left of the line, losses run left in grey with their words to the right. Each bar's figure on hover; the app's bar size (ga-channel-pages-plan.md CH6).",
    render: () => (
      <ChangeBars
        lostLabel="Lost visits"
        gainedLabel="Gained visits"
        rows={[
          { key: "a", label: "/hub/kapferer-brand-identity-prism/", detail: "9 → 17", change: 8, hover: "9 visits in the 30 days before, 17 in the last 30 days", href: "#" },
          { key: "b", label: "No page recorded", detail: "15 → 32", change: 17, hover: "15 visits in the 30 days before, 32 in the last 30 days", muted: true },
          { key: "c", label: "/ai-agency/", detail: "49 → 33", change: -16, hover: "49 visits in the 30 days before, 33 in the last 30 days", href: "#" },
        ]}
      />
    ),
  },
  {
    id: "conversions-map",
    name: "ConversionsMap — each conversion by page kind, channel, device or country",
    source: "src/ui/components/screens/ConversionsMap.tsx",
    use: "Conversions down the side, a kind across; a square in visits, as a rate of the column's visits, or in times, brighter for a bigger share of the row or a higher rate; Count, Columns and Compare dropdowns under the heading; a square's change against the month before when compared (conversion-charts-plan.md).",
    render: () => (
      <ConversionsMap
        title="Conversions"
        controls={<div className="flex flex-wrap items-center gap-2"><span className="text-[12px] text-secondary">Count: Visits · Columns: Page kind · Compare: The month before</span></div>}
        columns={[
          { key: "cupboards", name: "Cupboard Handles", visits: 6568, visitsBefore: 6100 },
          { key: "brand", name: "Brand", visits: 3534, visitsBefore: 3300 },
          { key: "unsorted", name: "Unclassified", visits: 6036, visitsBefore: 5800 },
        ]}
        rows={[
          { eventName: "purchase", name: "Purchase", counted: true, cells: [{ visits: 236, times: 236, visitsBefore: 205, timesBefore: 205 }, { visits: 201, times: 201, visitsBefore: 190, timesBefore: 190 }, { visits: 292, times: 292, visitsBefore: 260, timesBefore: 260 }] },
          { eventName: "add_to_cart", name: "Added to basket", counted: true, cells: [{ visits: 959, times: 4227, visitsBefore: 900, timesBefore: 4000 }, { visits: 640, times: 2818, visitsBefore: 700, timesBefore: 3100 }, { visits: 777, times: 3427, visitsBefore: 0, timesBefore: 0 }] },
        ]}
        count="visits"
        compare
        words={{ rowTotal: (row, total) => `${total.visits.toLocaleString("en-GB")} visits`, hover: (row, column, value) => `${row.name} → ${column.name}: ${value}`, hoverBefore: (before, change) => `, the month before ${before} (${change ?? "–"})`, shades: "a smaller to a bigger share of the row", empty: "none" }}
        newWord="new"
        exportName="conversions-map"
        csv={() => ""}
      />
    ),
  },
  {
    id: "conversions-by-kind",
    name: "ConversionsByKindChart — one conversion, a line a day per channel, device or country",
    source: "src/ui/components/screens/ConversionsByKindChart.tsx",
    use: "A tick box per line above the chart; one line alone fills the area under it; hover a day for every line's visits and conversions (conversion-charts-plan.md).",
    render: () => (
      <ConversionsByKindChart
        title="Conversions over time by kind"
        controls={<span className="text-[12px] text-secondary">Conversion: Purchase · Count: Visits · Columns: Channel</span>}
        columns={[{ key: "Organic Search", name: "Organic Search" }, { key: "Direct", name: "Direct" }]}
        points={["2026-09-01", "2026-09-02", "2026-09-03", "2026-09-04", "2026-09-05"].map((day, at) => ({ day, cells: [{ visits: 400 + at * 20, did: 14 + at, times: 14 + at }, { visits: 150 + at * 5, did: 6, times: 6 }] }))}
        count="visits"
        step="day"
        words={{ detail: (visits, did) => `${visits} visits, ${did} with Purchase`, csvHead: { day: "day", visits: "Visits", did: "Converted", times: "Times", rate: "Rate" } }}
        exportName="conversions-by-kind"
      />
    ),
  },
  {
    id: "conversions-over-time",
    name: "ConversionsOverTimeChart — one conversion a day, as a rate or visits for one",
    source: "src/ui/components/screens/ConversionsOverTimeChart.tsx",
    use: "The share of each day's visits that converted, or the visits it took for one; the span before as a dashed grey line when compared; alone, the line fills the area under it (conversion-charts-plan.md).",
    render: () => (
      <ConversionsOverTimeChart
        title="Conversions over time"
        controls={<span className="text-[12px] text-secondary">Conversion: Purchase · Show: Conversion rate · Compare: Nothing</span>}
        points={["2026-09-01", "2026-09-02", "2026-09-03", "2026-09-04", "2026-09-05"].map((day, at) => ({ day, visits: 1200 + at * 40, did: 40 + at * 3 }))}
        before={null}
        show="rate"
        step="day"
        words={{ now: "Last month", beforeName: "The month before", detail: (visits, did) => `${visits} visits, ${did} with Purchase`, csvHead: { day: "day", visits: "visits", did: "visits with it", figure: "Conversion rate" } }}
        exportName="conversions-over-time"
      />
    ),
  },
  {
    id: "channel-map",
    name: "ChannelMap — rows across columns, shaded by share",
    source: "src/ui/components/screens/ChannelMap.tsx",
    use: "Channels down the side, page groups across; each square a count, brighter for a bigger share of its row, its conversions beneath, figures on hover; a key under it (ga-channel-pages-plan.md CH9).",
    render: () => (
      <ChannelMap
        columns={["Service", "Content hub", "Brand", "No page recorded"]}
        rows={[
          { key: "o", label: "Organic Search", total: "192 visits", href: "#", cells: [{ visits: 69, conversions: 0, hover: "69 visits" }, { visits: 53, conversions: 0, hover: "53 visits" }, { visits: 26, conversions: 0, hover: "26 visits" }, { visits: 32, conversions: 0, hover: "32 visits" }] },
          { key: "d", label: "Direct", total: "40 visits", href: "#", cells: [{ visits: 6, conversions: 0, hover: "6 visits" }, { visits: 0, conversions: 0, hover: "No visits" }, { visits: 26, conversions: 3, hover: "26 visits, 3 conversions" }, { visits: 4, conversions: 0, hover: "4 visits" }] },
        ]}
        rowVisits={(row) => (row.key === "o" ? 192 : 40)}
        conversionsWord={(count) => `${count} conv.`}
        legend={{ visits: "69 · visits that started on that kind of page", conversions: "3 conv. · conversions those visits made", shades: "a smaller to a bigger share of the channel", empty: "no visits" }}
      />
    ),
  },
  {
    id: "hundred-grid",
    name: "HundredGrid — whole squares you can count",
    source: "src/ui/components/screens/HundredGrid.tsx, inside MapCard",
    use: "A figure as whole squares out of every 100, or every 1,000 for something rare, with a key beside it. For any split of any figure.",
    render: () => (
      <HundredGrid
        nowLabel="October"
        wasLabel="September"
        label="Out of every 100 visits"
        groups={[
          { key: "left", name: "Left straight away", count: 38, colour: CHART_ENGAGEMENT_NONE, was: "34", readout: [] },
          { key: "looked", name: "Looked around, then left", count: 48, colour: CHART_ENGAGEMENT_RAMP[0], was: "52", readout: [] },
          { key: "added", name: "Added to basket, then left", count: 8, colour: CHART_ENGAGEMENT_RAMP[2], was: "8", readout: [] },
          { key: "checkout", name: "Started checkout, then left", count: 3, colour: CHART_ENGAGEMENT_RAMP[4], was: "3", readout: [] },
          { key: "bought", name: "Bought", count: 3, colour: CHART_SERIES_ORANGE, was: "3", readout: [] },
        ]}
      />
    ),
  },
  {
    id: "hundred-strips",
    name: "HundredStrips — one share against another",
    source: "src/ui/components/screens/HundredStrips.tsx, inside MapCard",
    use: "Two rows of 100 cells with a band joining each thing's share in one to its share in the other. Any figure against any other, for any split.",
    render: () => (
      <HundredStrips
        topLabel="Out of every 100 visits"
        bottomLabel="Out of every 100 sales"
        lit={null}
        onLit={() => undefined}
        segments={[
          { key: "organic", name: "Organic Search", top: 37, bottom: 24, colour: stripColour(0), readout: [] },
          { key: "cross", name: "Cross-network", top: 25, bottom: 30, colour: stripColour(1), readout: [] },
          { key: "shopping", name: "Paid Shopping", top: 14, bottom: 15, colour: stripColour(2), readout: [] },
          { key: "direct", name: "Direct", top: 21, bottom: 22, colour: stripColour(3), readout: [] },
          { key: "paid", name: "Paid Search", top: 3, bottom: 9, colour: stripColour(4), readout: [] },
        ]}
      />
    ),
  },
  {
    id: "mirror-bars",
    name: "MirrorBars — two counts on one scale of steps",
    source: "src/ui/components/screens/MirrorBars.tsx, inside MapCard",
    use: "A bar a step, one count above the line and one below it, each half on its own size, with named zones behind. Keywords and clicks at each place on Google, visits and sales each hour.",
    render: () => (
      <MirrorBars
        topLabel="Keywords that got a click"
        bottomLabel="Clicks"
        zones={[{ upTo: "3", name: "Top 3" }, { upTo: "10", name: "4–10" }, { upTo: "12", name: "11–20" }]}
        bars={[[1, 72, 100], [2, 191, 405], [3, 122, 308], [4, 191, 414], [5, 188, 446], [6, 217, 554], [7, 185, 356], [8, 247, 458], [9, 207, 479], [10, 197, 315], [11, 135, 263], [12, 136, 310]].map(([place, top, bottom]) => ({
          key: String(place), label: String(place), heading: `Place ${place}`, top, bottom, readout: [],
        }))}
      />
    ),
  },
  {
    id: "shift-lines",
    name: "ShiftLines — where each thing sat before, and where it sits now",
    source: "src/ui/components/screens/ShiftLines.tsx, inside MapCard",
    use: "A row each: a hollow dot before, a filled dot now, joined by a line, orange where it got better and grey where it got worse, on one scale with named zones behind. A keyword's place on Google, a page's, a rate.",
    render: () => (
      <ShiftLines
        min={1}
        max={30}
        lowerIsBetter
        tick={(value) => (value === 30 ? "30+" : String(value))}
        fromKey="The 3 months before"
        toKey="The last 3 months"
        zones={[{ upTo: 3, name: "Top 3" }, { upTo: 10, name: "4–10" }, { upTo: 20, name: "11–20" }, { upTo: 30, name: "21 and below" }]}
        rows={[
          { key: "a", label: "door handles", from: 16.3, to: 13.2, figures: "16.3 → 13.2", detail: "40,809 shown", readout: [] },
          { key: "b", label: "black kitchen handles", from: 8.5, to: 10.6, figures: "8.5 → 10.6", detail: "6,674 shown", readout: [] },
          { key: "c", label: "kitchen cupboard handles", from: 21.1, to: 12.9, figures: "21.1 → 12.9", detail: "4,477 shown", readout: [] },
        ]}
      />
    ),
  },
  {
    id: "gain-loss-card",
    name: "GainLossCard — what came and what went, step by step",
    source: "src/ui/components/screens/GainLossCard.tsx",
    use: "Gained above the line and lost below it, each step a bar, with a line for gained less lost, its tick boxes, waiting and empty words, and a download. Keywords and pages Google started and stopped showing; links, products.",
    render: () => (
      <GainLossCard
        title="Keywords and pages, gained and lost"
        exportName="drawing-kit-gain-loss"
        csv={() => ""}
        host="acme-shop.test"
        from="2026-10-01"
        to="2026-10-28"
        step="week"
        ticks
        netLabel="Gained minus lost"
        startLegend="Gained"
        series={[
          { key: "new", name: "New keywords", colour: SITE_SERIES_COLOURS[3] },
          { key: "lost", name: "Lost keywords", colour: SITE_SERIES_COLOURS[1] },
        ]}
        steps={[["2026-10-01", "1 Oct", 1620, 1410], ["2026-10-08", "8 Oct", 1540, 1690], ["2026-10-15", "15 Oct", 1710, 1380], ["2026-10-22", "22 Oct", 1480, 1520]].map(([day, label, gained, lost]) => ({
          day: String(day), lastDay: String(day), label: String(label), counts: { new: Number(gained), up: 0, down: 0, lost: Number(lost) },
        }))}
      />
    ),
  },
  {
    id: "step-flow",
    name: "StepFlowChart — the steps to a sale",
    source: "src/ui/components/screens/StepFlowChart.tsx",
    use: "Any steps a visit can stop at: each step a box as tall as its visits, a band to the next, a red tail for those that stopped. Its tallest box is 120 pixels.",
    render: () => (
      <StepFlowChart
        steps={[
          { id: "start", name: "Started", visits: 35739 },
          { id: "product", name: "Saw a product", visits: 22130 },
          { id: "basket", name: "Added to basket", visits: 4916 },
          { id: "checkout", name: "Started checkout", visits: 1802 },
          { id: "bought", name: "Bought", visits: 954 },
        ]}
        words={{
          everyVisit: "Every visit",
          ofAll: (percent) => `${percent}% of all visits`,
          stopped: (visits) => `${visits} stopped here`,
          visits: (visits) => `${visits} visits`,
          visitsLabel: "Visits",
          ofAllLabel: "Of all visits",
          stoppedLabel: "Stopped here",
          ofStepLabel: (name) => `Of visits on ${name}`,
          route: (from, to) => `${from} to ${to}`,
          stoppedKey: "Red shows people who stopped here",
        }}
        format={(value) => value.toLocaleString("en-GB")}
      />
    ),
  },
  {
    id: "table-ticks",
    name: "TickCount and TickActions — how many are ticked, Clear all and Select top, beside a table's download",
    source: "src/ui/components/screens/TableTicks.tsx",
    use: "A table whose ticks choose what else the page shows. tickColumn draws the boxes, TickActions these two, in TableBar's actions.",
    render: () => (
      <div className="flex items-center gap-1">
        <TickCount ticks={{ keys: ["a"], most: 10 }} />
        <TickActions ticks={{ keys: ["a"], set: () => undefined, most: 10, limit: "" }} rows={[{ key: "a" }, { key: "b" }]} rowKey={(row) => row.key} />
      </div>
    ),
  },
  {
    id: "page-flow",
    name: "PageFlowChart — how visits moved through a website",
    source: "src/ui/components/screens/PageFlowChart.tsx",
    use: "Landing pages, the next page, the page after: boxes as tall as their visits, grey bands for the routes, a red tail for the visits that left, orange dots for conversions; click a box to follow its routes (landing-pages-flow-plan.md LF2).",
    render: () => (
      <PageFlowChart
        columns={[{ title: "Landing pages", summary: "709 visits · ▼ 296 left · ● 3" }, { title: "Next page", summary: "413 visits · ▼ 183 left · ● 6" }, { title: "Page after", summary: "230 visits · ▼ 112 left · ● 4" }]}
        nodes={[
          { id: "0:/", column: 0, label: "/", visits: 159, left: 46, conversions: 1, hover: "/: 159 visits" },
          { id: "0:/ai-agency/", column: 0, label: "/ai-agency/", visits: 141, left: 52, conversions: 2, hover: "/ai-agency/: 141 visits" },
          { id: "0:~more", column: 0, label: "(74 more pages)", visits: 242, left: 58, conversions: 0, hover: "74 more pages" },
          { id: "1:/ai-agency/", column: 1, label: "/ai-agency/", visits: 96, left: 39, conversions: 4, hover: "/ai-agency/: 96 visits" },
          { id: "1:/about-us/", column: 1, label: "/about-us/", visits: 58, left: 22, conversions: 1, hover: "/about-us/: 58 visits" },
          { id: "2:/case-study/", column: 2, label: "/case-study/", visits: 28, left: 15, conversions: 0, hover: "/case-study/: 28 visits" },
        ]}
        bands={[
          { from: "0:/", to: "1:/ai-agency/", visits: 38, conversions: 2, landings: ["0:/"], hover: "/ → /ai-agency/: 38 visits, 2 conversions" },
          { from: "0:/", to: "1:/about-us/", visits: 22, conversions: 1, landings: ["0:/"], hover: "/ → /about-us/: 22 visits" },
          { from: "0:~more", to: "1:/ai-agency/", visits: 52, conversions: 1, landings: ["0:~more"], hover: "74 more pages → /ai-agency/: 52 visits" },
          { from: "1:/ai-agency/", to: "2:/case-study/", visits: 12, conversions: 0, landings: ["0:/"], hover: "/ai-agency/ → /case-study/: 12 visits" },
        ]}
        legend={{ conversions: "Conversions, on a page or the route that led to it — bigger for more", left: "Visits that left there" }}
        figuresOf={(node) => (node.conversions > 0 ? `${node.visits} · ● ${node.conversions}` : `${node.visits}`)}
      />
    ),
  },
  {
    id: "table",
    name: "Table — Websites' kind",
    source: "src/ui/components/screens/DataTable.tsx, TableBar.tsx, Table.tsx, app/sites/_components/SiteCells.tsx; ListTable.tsx puts the bar and the table together, so a screen takes that whole",
    use: "Search and filters above; the bar with its count and download; headings that sort; keywords white (RecordLinkCell), pages by their address in blue, the title on hover only (PageLinkCell); numbered pages, 25/50/75/100 rows. Fits the page: never a minimum width.",
    render: () => (
      <DataTable
        rows={ROWS}
        columns={COLUMNS}
        rowKey={(row) => row.keyword}
        empty={{ icon: <Search className="h-5 w-5" />, label: "Nothing matches that." }}
        search={{ value: "", onChange: noop, placeholder: "Find a keyword…" }}
        filters={<Select value="" onChange={noop} chip={{ label: "Intent" }}><option value="">Every intent</option></Select>}
        cardHeader={<TableBar footer={{ isLoading: false, totalCount: 1000 }} noun="keywords" actions={<DownloadButton label="Download CSV" busyLabel="Making the file…" onClick={noop} />} />}
        sort={{ key: "volume", direction: "desc", onSort: noop }}
        footer={{ mode: "paged", page: 1, totalPages: 40, totalCount: 1000, pageSize: 25, isLoading: false, onPageChange: noop, numbered: true, rowsChoice: { choices: [25, 50, 75, 100], value: 25, onChange: noop } }}
        minWidthClassName=""
      />
    ),
  },
  {
    id: "hakken-sees",
    name: "What Hakken sees — the speech bubble",
    source: "src/ui/components/screens/HakkenSees.tsx (SeesBubble), HakkenSeesEye.tsx",
    use: "Opened from the eye in the top bar (2026-10-30, the Conversions canvas): a speech bubble under the eye, over the page, its tail on the eye — what the page means, then up to three steps to do first. It grows with the words.",
    render: () => (
      <div className="flex justify-end pb-[280px] pr-8">
        <SeesEye
          open
          fresh={false}
          count={2}
          onClick={noop}
          bubble={(
            <SeesBubble
              says={[
                "6 of your 13 conversions did not happen once last month.",
                "Either nobody did them, or Google Analytics has stopped recording them.",
              ]}
              steps={[{ words: "Check the 6 are still set up in Google Analytics.", link: "See the 6", href: "#" }]}
            />
          )}
        />
      </div>
    ),
  },
  {
    id: "dates-menu",
    name: "The Dates menu",
    source: "src/ui/components/screens/DatesMenu.tsx",
    use: "Every section's date menu: a chip naming its choice, opening the seven periods with the days each covers, then custom dates.",
    render: () => <DatesMenu value={{ period: "lastMonth" }} newest="2026-10-28" onChange={noop} />,
  },
  {
    id: "sees-eye",
    name: "The eye, and its tooltip",
    source: "src/ui/components/screens/HakkenSeesEye.tsx, Tooltip.tsx",
    use: "After the page title in every header: opens What Hakken sees; the count of new steps beside it; the tooltip while the mouse rests on it.",
    render: () => (
      <div className="flex flex-col gap-10 pt-10">
        <div className="flex items-center gap-3"><span className="text-2xl font-bold tracking-tight text-foreground">kordatackle.com</span><SeesEye open={false} fresh count={2} onClick={noop} /></div>
        <div className="flex items-center gap-3"><span className="text-2xl font-bold tracking-tight text-foreground">kordatackle.com</span><SeesEye open fresh={false} count={2} onClick={noop} /></div>
      </div>
    ),
  },
  {
    id: "link-arrow",
    name: "A quiet link onward",
    source: "src/ui/components/screens/Figure.tsx (href arrow), lucide ArrowUpRight",
    use: "Under a card: where to see the rest.",
    render: () => <a href="#" className="inline-flex items-center gap-1.5 text-[12px] text-secondary hover:text-foreground">See all 1,000<ArrowUpRight className="h-3.5 w-3.5" /></a>,
  },
];

export function renderParts(): { id: string; name: string; source: string; use: string; html: string }[] {
  return PARTS.map((part) => ({
    id: part.id,
    name: part.name,
    source: part.source,
    use: part.use,
    html: renderToStaticMarkup(<ToastProvider><UIProvider>{part.render()}</UIProvider></ToastProvider>),
  }));
}
