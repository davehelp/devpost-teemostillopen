export interface GridGraphQLResponse<T> {
  data?: T;
  errors?: Array<{ message: string }>;
}

export interface GridTitle {
  id: string;
  name: string;
}

export interface GridSeriesNode {
  id: string;
  startTimeScheduled: string;
  teams: Array<{ baseInfo: { id: string; name: string } }>;
}

export interface GridDraftAction {
  type: string;
  sequenceNumber: string;
  drafter: { id: string; type: string };
  draftable: { id: string; name: string; type: string };
}

export interface GridGameState {
  id: string;
  sequenceNumber?: number;
  finished?: boolean;
  draftActions: GridDraftAction[];
  teams: Array<{
    id: string;
    name: string;
    side: string;
    won?: boolean;
    players?: Array<{
      id: string;
      name: string;
      character?: { id: string; name: string } | null;
    }>;
  }>;
}

export interface GridSeriesState {
  id: string;
  finished: boolean;
  format?: string;
  games: GridGameState[];
}
