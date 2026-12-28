/* Switches for what was added on the night of Dec 23-24, 2026. 1 = on, 0 = off. Nothing else needs to change to turn a part off:
   flow  page changes that slide, the section tabs that stay in view, "next" at the end of a page, keyboard, swipe
   dock  the live bar on every tab
   sheet tap any bet, anywhere, for everything about it
   ask   the search box that answers questions about the record
   drag  the ride follows a finger or the mouse
   dots  the Slice lab's "Dots" view
   luck  "Skill or luck"
   paths how a game went, minute by minute
   share a picture of the open bets or a day's results
   surf  the hoops win chance in 3D (Under the hood)
   board the live board: every bet that is on, side by side
   fit   "What it said, what happened" on the backtests
   rule  "Try the rule" on the How pages
   tale  the sentence about a day's swings on Home
   ways  "50 ways it ends" in a bet's sheet
   night "How tonight ends" on Home
   road  "The road ahead" on the live pages
   nflgame what the model expects in any NFL game of the week, from "Coming up"
   news  the row with what is new on Home, until it is closed or January 4
   lines where the line went since it opened, for every hoops bet of this season
   moves how the line moved after we bet, all hoops bets at once (live results)
   why   what moved a hoops bet's win chance, group by group, and the reasons also after the game
   slate every game the model scored that day, on hoops Today
   story "Follow one bet": a bet from the morning's board to the season's line, one picture at a time
   season "The season in pictures": every bet so far, for all models or one of them, on a full screen
   tv    the channel of every game with a bet, and of the NFL games coming up
   pulse live bets on the NFL page: score, count so far, chance to win now
   bowls the bowls still to come on the football tab: channels, lines, chances, the playoff bracket
   half  halftime totals: our number against DraftKings' live one for every hoops game at the half, and the record so far
   women women's college hoops on paper: one more stop on the hoops tab
   tap   one tap to the bet slip: the book's own link on every open bet, one button for the whole hoops card
   boost "Got a profit boost?" on Home: the open bets it is worth most on, any size
   bell  alerts on the phone: new bets on the lock screen (the PC sends them: ncsun_phone.py off stops that)
   czr   the hoops card is made at Caesars' own numbers (ncsun_book.py): the words, the backtest and "now -8.5" follow; 0 = the best of the three books
   nflwin the chance to win now on NFL props while the game is on
   fifty every fight of the UFC card 50 times
   replay a finished day of hoops bets again in half a minute
   mine  "My bets": your own tickets, kept in your browser
   On the PC: python ncsun_site1224.py off <part>   (and "on", "status") */
window.NCSUN_FLAGS = { flow: 1, dock: 1, sheet: 1, ask: 1, drag: 1, dots: 1, luck: 1, paths: 1, share: 1, surf: 1, board: 1, fit: 1, rule: 1, tale: 1, ways: 1, night: 1, road: 1, mine: 1, replay: 1, nflgame: 1, fifty: 1, nflwin: 1, lines: 1, moves: 1, why: 1, slate: 1, story: 1, season: 1, tv: 1, pulse: 1, bowls: 1, news: 1, half: 1, women: 0, czr: 1, tap: 1, boost: 1, bell: 1 };
