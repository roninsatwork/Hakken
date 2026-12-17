import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { useTranslations } from "next-intl";
import { Bot, Building2, TrendingUp } from "lucide-react";

import { Leaderboard } from "@/src/ui/components/screens/Leaderboard";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import type { AgentLeaderboardRow, CompanyLeaderboardRow, Translate, UserLeaderboardRow } from "./types";
import { formatUsdAmount, getAgentMessageCount } from "./costFormatters";

type AICostLeaderboardsProps = {
  adminOverview: Translate;
  topAgents?: AgentLeaderboardRow[];
  topCompanies?: CompanyLeaderboardRow[];
  topUsers?: UserLeaderboardRow[];
};

/**
 * The part each leaderboard sits in.
 *
 * Three copies of this card sat inline, differing only in their icon, their
 * title and their animation delay. The rows inside them are `Leaderboard`'s
 * job; the part is this. In the new look it's a numbered `SectionBar` with the
 * rows under it and nothing behind them: it was a rounded, blurred card.
 */
function LeaderboardPanel({
  number,
  icon,
  title,
  delay,
  className = "",
  children,
}: {
  number: number;
  icon: ReactNode;
  title: string;
  delay: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.section
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay }}
      className={`flex flex-col gap-4 ${className}`.trim()}
    >
      <SectionBar number={number} icon={icon} title={title} />
      <div className="flex flex-col">{children}</div>
    </motion.section>
  );
}

export function AICostLeaderboards({ adminOverview, topAgents, topCompanies, topUsers }: AICostLeaderboardsProps) {
  const t = useTranslations("ai.costs.leaderboards");
  const empty = adminOverview("leaderboards.empty");

  return (
    <div className="flex flex-col gap-6 mt-2">
      {/* One under the other, full width, as the charts above (AGENTS.md: no half-width parts). Side by side, one spilled past a 1,330 window. */}
      <div className="flex flex-col gap-9">
        <LeaderboardPanel
          number={5}
          icon={<Building2 />}
          title={adminOverview("leaderboards.tenants")}
          delay={0.6}
        >
          <Leaderboard<CompanyLeaderboardRow>
            rows={topCompanies ?? []}
            rowKey={(company) => company.id}
            nameHeader={t("companyColumn")}
            name={(company) => company.name}
            avatar={{ src: (company) => company.logo }}
            empty={empty}
            stats={[
              {
                key: "messages",
                header: t("messages"),
                cell: (company) => company.messages.toLocaleString(),
              },
              {
                key: "cost",
                header: t("cost"),
                // The token, not the raw #f43f5e this used to carry: a
                // hard-coded rose ignores the Aesthetics screen entirely.
                className: "text-destructive",
                cell: (company) => formatUsdAmount(company.cost, 4),
              },
            ]}
          />
        </LeaderboardPanel>

        <LeaderboardPanel
          number={6}
          icon={<TrendingUp />}
          title={adminOverview("leaderboards.initiators")}
          delay={0.7}
        >
          <Leaderboard<UserLeaderboardRow>
            rows={topUsers ?? []}
            rowKey={(user) => user.id}
            nameHeader={t("personColumn")}
            name={(user) => user.name}
            sub={(user) => user.companyName}
            avatar={{ src: (user) => user.image }}
            empty={empty}
            stats={[
              {
                key: "messages",
                header: t("messages"),
                cell: (user) => user.messages.toLocaleString(),
              },
              {
                key: "cost",
                header: t("cost"),
                className: "text-destructive",
                cell: (user) => formatUsdAmount(user.cost, 4),
              },
            ]}
          />
        </LeaderboardPanel>
      </div>

      <LeaderboardPanel
        number={7}
        icon={<Bot />}
        title={t("topAgents")}
        delay={0.8}
        className="w-full"
      >
        <Leaderboard<AgentLeaderboardRow>
          rows={topAgents ?? []}
          rowKey={(agent) => agent.id}
          nameHeader={t("agentColumn")}
          name={(agent) => agent.name}
          sub={() => t("autonomousProcess")}
          avatar={{ src: (agent) => agent.avatar }}
          empty={empty}
          stats={[
            {
              key: "messages",
              header: t("messages"),
              cell: (agent) => getAgentMessageCount(agent.interactions, agent.messages).toLocaleString(),
            },
            {
              key: "cost",
              header: t("cost"),
              className: "text-destructive",
              cell: (agent) => formatUsdAmount(agent.cost, 4),
            },
          ]}
        />
      </LeaderboardPanel>
    </div>
  );
}
