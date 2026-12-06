# Daily Puzzles × Dialog Star Points — Reward Economics Spec

Spec for implementing Star Points rewards for the Daily Puzzles feature in the 5G Boosters prototype (MyDialog mini program). **Dialog's existing Star Points rules are unchanged.** This file replaces the prototype's current puzzle rewards (+50 GIGS per puzzle, +150 GIGS completion bonus).

---

## 1. Fixed constraints (current Star Points rules — do not change)

| Rule | Value | Source / status |
|---|---|---|
| Value of 1 Star Point | Rs 1 | Dialog |
| Earn rate on Dialog reloads and bills | 1% of spend (1 point per Rs 100) | Dialog FAQ |
| Partner merchant earning | Only on transactions above Rs 100 | Dialog Star Points FAQ |
| Minimum balance | 100 points must stay in the account; only points above 100 can be redeemed | Dialog |
| Fractional points | **Unknown.** Award whole points only in this feature | Assumption |

**Design principle:** a typical month of puzzle play must never earn more Star Points than a typical customer earns from spending. Reference points:

| Customer | Monthly spend | Star Points from spending |
|---|---|---|
| Fun Blaster (Worry Free) | Rs 348 | ~3.5 |
| Unlimited Blaster (Worry Free) | Rs 1,599 | ~16 |
| Rs 2,500 Dialog Pay shop payment | Rs 2,500 | 25 |

Puzzle rewards sit at **roughly Rs 30–40 per month for a highly engaged player**. That's meaningful to a low-spending customer but costs Dialog little per player.

---

## 2. Reward rules

### 2.1 Daily completion reward
- Three puzzles per day.
- **No Star Points for individual puzzles.** Show progress only (1/3, 2/3).
- Solving **all three** in one day triggers one daily reward drawn from this table:

| Outcome | Star Points | Probability |
|---|---|---|
| Standard | 1 | 85% |
| Lucky | 3 | 12% |
| Jackpot | 10 | 3% |

Expected value per completed day: (1 × 0.85) + (3 × 0.12) + (10 × 0.03) = **1.51 Star Points**.

Rationale: a variable reward feels more exciting than a fixed one at the same expected cost. The reward is free to play (no purchase needed to enter).

### 2.2 Streak bonus
- **+5 Star Points** for completing all three puzzles on **7 consecutive days**.
- The streak counter resets to 0 after the bonus is paid, or after a missed day.
- Day boundaries use **Asia/Colombo** time (midnight to midnight).

### 2.3 Monthly cap
- Maximum **40 puzzle Star Points per calendar month per NIC** (Star Points accounts are linked to NIC).
- Once the cap is reached: puzzles stay playable, but rewards show "Monthly Star Points limit reached — resets on the 1st".
- The cap applies to the sum of daily rewards and streak bonuses.

### 2.4 Expected earnings per player

| Player type | Active days per month | Expected Star Points per month |
|---|---|---|
| Casual | 8 | ~12 (no streaks) |
| Regular | 15 | ~28 (about 1 streak) |
| Daily | 30 | 40 (hits the cap) |

---

## 3. Config (make these editable constants, not hard-coded)

```json
{
  "puzzlesPerDay": 3,
  "pointsPerIndividualPuzzle": 0,
  "dailyRewardTable": [
    { "label": "Standard", "points": 1, "probability": 0.85 },
    { "label": "Lucky", "points": 3, "probability": 0.12 },
    { "label": "Jackpot", "points": 10, "probability": 0.03 }
  ],
  "streakLengthDays": 7,
  "streakBonusPoints": 5,
  "monthlyCapPerNic": 40,
  "timezone": "Asia/Colombo",
  "starPointValueLkr": 1,
  "starPointsMinimumBalance": 100,
  "effectiveCostRatio": 0.40
}
```

Validation: the probabilities in `dailyRewardTable` must sum to 1.0.

---

## 4. Cost model

**Formula**

```
Monthly cost to Dialog (Rs) = monthly active players × average Star Points per player × Rs 1 × effective cost ratio
```

- **Effective cost ratio (placeholder 0.40):** not every point is redeemed, and points redeemed for Dialog's own services (reloads, data) cost Dialog less than face value. **Replace this with Dialog's actual figure.**
- Assumed average across all players: **35 Star Points per month** (a mix of casual, regular and daily players, kept under the 40 cap).

| Monthly active players | Star Points issued per month | Face value per month | Effective cost per month (40%) | Effective cost per year |
|---|---|---|---|---|
| 100,000 | 3.5M | Rs 3.5M | Rs 1.4M | Rs 16.8M |
| 500,000 | 17.5M | Rs 17.5M | Rs 7.0M | Rs 84M |
| 1,000,000 | 35M | Rs 35M | Rs 14.0M | Rs 168M |

**Break-even:** the game needs to generate more than about **Rs 14 a month in extra profit per active player** (35 points × Rs 0.40). Expected sources:
- Paid 5G booster purchases prompted after puzzle sessions
- Dialog Pay transactions from players returning to the app daily
- Lower churn among engaged players (measure against a control group)

---

## 5. Implementation notes

### Ledger
- Record every award as a ledger entry: `{ entryId, nic, msisdn, date (Asia/Colombo), type: "daily" | "streak", points, rewardTier, createdAt }`.
- **Idempotency:** at most one `daily` entry per NIC per date, and one `streak` entry per completed streak. Retries must not double-award.
- Check the monthly cap **before** writing an entry. If the award would exceed the cap, award only the remainder (e.g. 2 points left → award 2).

### Anti-abuse
- Cap per **NIC**, not per number, so a customer with several SIMs can't multiply rewards.
- One active puzzle session per device at a time.
- Flag accounts that solve all three puzzles in implausibly short times.

### UI copy
- Always show the rupee value: "+1 Star Point (Rs 1)", "+10 Star Points (Rs 10) — Jackpot!"
- Daily progress: "2 of 3 solved — finish today to earn Star Points"
- Streak: "Day 5 of 7 — 2 more days for +5 Star Points"
- Cap: "You've earned 32 of 40 puzzle Star Points this month"
- **Minimum balance helper** (important — most Worry Free customers never reach 100 points from spending alone): "You have 74 Star Points — 26 more until you can start redeeming"

### Redemption
- No new redemption logic. Puzzle points go into the customer's normal Star Points balance and follow existing Dialog rules (including the 100-point minimum).
- Optional (needs Dialog approval): highlight "Spend Star Points on a 5G booster" as the first redemption option after a puzzle reward.

---

## 6. Open questions for Dialog (placeholders until answered)

1. Does Dialog keep fractional Star Points or round down? (This feature avoids the issue by awarding whole points only.)
2. What is the real effective cost per redeemed Star Point, and what share of points goes unredeemed?
3. Can puzzle-earned points be tagged in the ledger for reporting and campaign tracking?
4. Does a free-to-play random reward (the Lucky and Jackpot tiers) need any regulatory sign-off in Sri Lanka?
5. Can a sponsor brand fund the points for sponsored puzzles?

---

## 7. Success metrics (for a controlled trial)

| Metric | What it shows |
|---|---|
| Daily active puzzle players / MyDialog monthly active users | Reach |
| Share of players completing all 3 puzzles | Engagement |
| 7-day streak completion rate | Habit formation |
| Share of players crossing the 100-point redeemable threshold | Whether Star Points become usable for low spenders |
| Booster purchase rate, puzzle players vs control group | Revenue effect |
| Dialog Pay transactions per player vs control group | Payments effect |
| 90-day churn, puzzle players vs control group | Retention |
| Effective cost per active player per month | Cost check against the Rs 14 break-even |
