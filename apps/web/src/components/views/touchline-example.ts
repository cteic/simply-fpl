// A fictional match, only used in the public marketing tour.
export function goalExample(after: boolean) {
  const gw = after ? 61 : 53;
  const total = 1035 + gw;
  const me = {
    id: 1,
    rank: after ? 2 : 3,
    team: 'Turnstile XI',
    gw,
    total,
    isMe: true,
    gap: 0,
    movement: after ? 1 : 0,
  };
  const rival = {
    id: 2,
    rank: after ? 3 : 2,
    team: 'Corner Club',
    gw: 51,
    total: 1094,
    gap: 1094 - total,
    isMe: false,
    movement: after ? -1 : 0,
  };
  const leader = {
    id: 3,
    rank: 1,
    team: 'Arcade Athletic',
    gw: 59,
    total: 1099,
    gap: 1099 - total,
    isMe: false,
  };
  return {
    gw,
    rank: after ? 412300 : 442800,
    position: me.rank,
    rows: after ? [leader, me, rival] : [leader, rival, me],
  };
}
