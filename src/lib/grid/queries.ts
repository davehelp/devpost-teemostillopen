export const TITLES_QUERY = `
  query Titles {
    titles {
      id
      name
    }
  }
`;

export const RECENT_LOL_SERIES_QUERY = `
  query RecentLolSeries($titleId: ID!) {
    allSeries(
      filter: { title: { id: { in: [$titleId] } } }
      orderBy: StartTimeScheduled
      last: 12
    ) {
      totalCount
      edges {
        node {
          id
          startTimeScheduled
          teams {
            baseInfo {
              id
              name
            }
          }
        }
      }
    }
  }
`;

export const SERIES_STATE_QUERY = `
  query SeriesState($id: ID!) {
    seriesState(id: $id) {
      id
      finished
      format
      games {
        id
        sequenceNumber
        finished
        draftActions {
          type
          sequenceNumber
          drafter { id type }
          draftable { id name type }
        }
        teams {
          id
          name
          side
          won
          players {
            id
            name
            character { id name }
          }
        }
      }
    }
  }
`;
