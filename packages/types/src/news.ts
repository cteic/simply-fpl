export type PlayerNewsStatus = 'available' | 'doubt' | 'suspended' | 'injured' | 'unavailable';

export interface PlayerNewsItem {
  id: number;
  web_name: string;
  element_type: number;
  team_id: number;
  chance_of_playing_next_round: number | null;
  news: string;
  status: PlayerNewsStatus;
}

export interface TeamNewsGroup {
  team_id: number;
  team_name: string;
  team_short_name: string;
  players: PlayerNewsItem[];
  summary?: string | null;
}

export interface TeamNewsResponse {
  generated_at: string;
  teams: TeamNewsGroup[];
}

export interface EntryNewsResponse {
  generated_at: string;
  entry_id: number;
  players: PlayerNewsItem[];
}
