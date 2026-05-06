import "dotenv/config";

const TBA_API_KEY = process.env.TBA_API_KEY;
if (!TBA_API_KEY) {
  console.error("Missing TBA_API_KEY in .env");
  process.exit(1);
}

const BASE_URL = "https://www.thebluealliance.com/api/v3";

interface DistrictRanking {
  team_key: string;
  rank: number;
  point_total: number;
  event_points: {
    district_cmp: boolean;
    total: number;
    event_key: string;
    qual_points: number;
    alliance_points: number;
    elim_points: number;
    award_points: number;
  }[];
  rookie_bonus: number;
}

interface Team {
  key: string;
  team_number: number;
  nickname: string;
  city: string;
  state_prov: string;
  country: string;
}

async function tbaFetch<T>(endpoint: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    headers: { "X-TBA-Auth-Key": TBA_API_KEY! },
  });
  if (!res.ok) {
    throw new Error(`TBA API error: ${res.status} ${res.statusText} for ${endpoint}`);
  }
  return res.json() as Promise<T>;
}

async function main() {
  const year = 2026;
  const districtKey = `${year}ne`;

  console.log(`Fetching district rankings for ${districtKey}...`);
  const rankings = await tbaFetch<DistrictRanking[]>(`/district/${districtKey}/rankings`);

  console.log(`Fetching team list for district ${districtKey}...`);
  const teams = await tbaFetch<Team[]>(`/district/${districtKey}/teams`);

  // Build a map of team details
  const teamMap = new Map<string, Team>();
  for (const team of teams) {
    teamMap.set(team.key, team);
  }

  // Filter to MA teams and compute pre-DCMP points
  const maTeams = rankings
    .map((r) => {
      const team = teamMap.get(r.team_key);
      if (!team || team.state_prov !== "Massachusetts") return null;

      // Sum only non-district-championship event points
      const preDcmpPoints =
        r.event_points
          .filter((ep) => !ep.district_cmp)
          .reduce((sum, ep) => sum + ep.total, 0) + r.rookie_bonus;

      return {
        rank: r.rank,
        team_number: team.team_number,
        nickname: team.nickname,
        city: team.city,
        point_total: r.point_total,
        pre_dcmp_points: preDcmpPoints,
      };
    })
    .filter((t) => t !== null)
    .sort((a, b) => b.pre_dcmp_points - a.pre_dcmp_points);

  console.log("Rank,Team,Pre-DCMP Pts,Total Pts,City,Name");
  for (let i = 0; i < maTeams.length; i++) {
    const t = maTeams[i];
    const name = t.nickname.includes("\t") ? `"${t.nickname}"` : t.nickname;
    const city = t.city.includes("\t") ? `"${t.city}"` : t.city;
    console.log(`${i + 1},${t.team_number},${t.pre_dcmp_points},${t.point_total},${city},${name}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
