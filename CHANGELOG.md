# Changelog

## [0.22.3](https://github.com/cteic/simply-fpl/compare/v0.22.2...v0.22.3) (2026-12-24)


### Bug Fixes

* **worker:** keep the cached FPL body when a refresh is not JSON ([13f79e4](https://github.com/cteic/simply-fpl/commit/13f79e4a65b3990282835ba51eaf97bea9cb43a8))
* **worker:** refresh busy FPL cache keys before they expire ([5f4f992](https://github.com/cteic/simply-fpl/commit/5f4f9927c1b88eae1cb78dd8b644071c7f5f52ba))
* **worker:** refresh busy FPL cache keys before they expire ([2f9c398](https://github.com/cteic/simply-fpl/commit/2f9c39800ea6742b4d27d4c0854840f597ea3cca))

## [0.22.2](https://github.com/cteic/simply-fpl/compare/v0.22.1...v0.22.2) (2026-12-23)


### Bug Fixes

* **web:** report errors once analytics has loaded and retry a failed download ([ddedae5](https://github.com/cteic/simply-fpl/commit/ddedae58ba56db6b1080c11f6d1e4ce825d51eb0))


### Performance Improvements

* **web:** load a returning visitor's dashboard sooner and defer analytics ([f653a96](https://github.com/cteic/simply-fpl/commit/f653a96e0bbe6dcc662cdd9073bcaa020fa89d9e))

## [0.22.1](https://github.com/cteic/simply-fpl/compare/v0.22.0...v0.22.1) (2026-12-23)


### Bug Fixes

* **deps:** pin domutils 3 to the patched 4.1 line ([b81a458](https://github.com/cteic/simply-fpl/commit/b81a458c993edd505b8ad907bce47a1985dfbb1a))
* **deps:** pin domutils 3 to the patched 4.1 line ([9ccd989](https://github.com/cteic/simply-fpl/commit/9ccd989aba7d7071d22b62ae69a489e5d3523df0))
* **web:** keep the footer links inside a phone screen ([9cfce1d](https://github.com/cteic/simply-fpl/commit/9cfce1d8b77527c8402881b872b353007111dfe2))
* **web:** keep the footer links inside a phone screen ([2855f76](https://github.com/cteic/simply-fpl/commit/2855f76dc5edda08fb96da75ddb2408295dd11ab))

## [0.22.0](https://github.com/cteic/simply-fpl/compare/v0.21.0...v0.22.0) (2026-12-22)


### Features

* **mobile:** add the Touchline 98 screens ([cce8633](https://github.com/cteic/simply-fpl/commit/cce86337b4d8a5d33072549f521a744279570994))
* **mobile:** add the Touchline 98 screens ([d0bd443](https://github.com/cteic/simply-fpl/commit/d0bd443764a2ffa6ad32e7f8e22af956eebbd1f7))
* **ui:** add the Touchline 98 theme and components ([20520c9](https://github.com/cteic/simply-fpl/commit/20520c920def27b842d62c80d1cb2eedb63e8d16))
* **ui:** add the Touchline 98 theme and components ([de488be](https://github.com/cteic/simply-fpl/commit/de488beab35b055ddba465e622b3b0fb4dc52a41))
* **web:** switch the web app and the default theme to Touchline 98 ([fae7dbb](https://github.com/cteic/simply-fpl/commit/fae7dbbe348868f21eb857a09c210fd29ad0addc))
* **web:** switch the web app and the default theme to Touchline 98 ([ab95fb9](https://github.com/cteic/simply-fpl/commit/ab95fb9b370a89995c0fda4ce4d15561c6f16aa5))


### Bug Fixes

* **deps:** override plist to 5.x to clear GHSA-rwwr-mcmf-whxp ([74742d7](https://github.com/cteic/simply-fpl/commit/74742d769e6ca73484e6b723e767b221e8038463))
* **deps:** override plist to 5.x to clear GHSA-rwwr-mcmf-whxp ([352bfa9](https://github.com/cteic/simply-fpl/commit/352bfa9d3399a5367391ca5dda65e0ebb02e172f))
* **deps:** require Node 22.12 for the ESM-only plist ([f90ed20](https://github.com/cteic/simply-fpl/commit/f90ed208387329a7b9e5efd9e7bc4bba233a157d))
* **i18n:** keep the French first-place suffix for negative ordinals ([81a700c](https://github.com/cteic/simply-fpl/commit/81a700c1c9bf645be1ade1e4c2d28eac4b60a65f))
* **i18n:** replace em dashes in six locales and translate the footer non-affiliation line ([c5d361b](https://github.com/cteic/simply-fpl/commit/c5d361bd5f76645c2cbc80aed22230588e84ff53))
* **mobile:** translate the league expansion labels and align the goal note ([cd96907](https://github.com/cteic/simply-fpl/commit/cd96907c83a8bd2f0d2763f5328d91bb7155cdec))
* **ui:** bind the Touchline labels and ownership to the selected locale ([054696d](https://github.com/cteic/simply-fpl/commit/054696d794652d1581801ad47ff997ac57143a53))
* **ui:** mark a list-view captain whose name has no suffix ([e2802af](https://github.com/cteic/simply-fpl/commit/e2802af4bb95e27550453fde71bcfae9a334f0ae))
* **ui:** show the autosub marker in the Touchline list view ([4183201](https://github.com/cteic/simply-fpl/commit/4183201440fcf63f6b9c9ae02baecadfafa325cc))
* **ui:** show the autosub marker in the Touchline list view ([cae055f](https://github.com/cteic/simply-fpl/commit/cae055f6b62d001799949803c1b8da61a62a88c8))
* **web:** drop em dashes from the manifest and the status title ([9f50e67](https://github.com/cteic/simply-fpl/commit/9f50e672ec5bc7260bace484349696cab2035132))
* **web:** keep the social image on every public page and drop em dashes from titles ([b3ea461](https://github.com/cteic/simply-fpl/commit/b3ea4615b08bd2f6b28852894bf34d057af334fe))
* **web:** leave price predictions out of llms.txt until the prices flag is on ([9639598](https://github.com/cteic/simply-fpl/commit/9639598c980c6e44588955e580dffca9ec3d30c9))
* **web:** leave Pro pricing out of llms.txt until sign-in is live ([5b2a0aa](https://github.com/cteic/simply-fpl/commit/5b2a0aa4915cdd566cee95c35bf1fd929dea21db))
* **web:** let the league link and motion button name themselves ([7bf0c83](https://github.com/cteic/simply-fpl/commit/7bf0c8326f4d984e7800625f1107b9b8c054d65d))
* **web:** list only live pages for crawlers and name search and AI crawlers in robots.txt ([6bf3162](https://github.com/cteic/simply-fpl/commit/6bf3162befedb0cd72058e94bd1c64a0dcd750a4))
* **web:** make structured data follow the feature flags and add FAQ data to support ([6da7734](https://github.com/cteic/simply-fpl/commit/6da7734d09423977d9bf10b96affd6821cfa4620))
* **web:** show the non-affiliation line once and link public pages from the footer ([ea35a6b](https://github.com/cteic/simply-fpl/commit/ea35a6bdeb23d6a8969f734074f374287a993cd4))
* **web:** site audit fixes for public pages, metadata, crawler files and copy ([9d2a333](https://github.com/cteic/simply-fpl/commit/9d2a33348a408c53322671a5dbbecc04e9cc0488))
* **web:** translate the footer navigation label ([31e52cb](https://github.com/cteic/simply-fpl/commit/31e52cb1f9ac51688b758d9f5ac790ab4448b5ea))

## [0.21.0](https://github.com/cteic/simply-fpl/compare/v0.20.3...v0.21.0) (2026-12-20)


### Features

* **web:** add a fictional MCP matchday brief ([8724c59](https://github.com/cteic/simply-fpl/commit/8724c590f9470bfd3f6e8b9f6a2a29a9bb64cb75))


### Bug Fixes

* **features:** give double gameweek replay matches their own minutes ([81d067b](https://github.com/cteic/simply-fpl/commit/81d067be59f0a7fbd78e663f62465fe82f1eccbd))
* **fpl-client:** wait 20 minutes before projecting bonus ([291fdda](https://github.com/cteic/simply-fpl/commit/291fddaca7fecf8282e7ba6d575cbb232c9e2400))
* **web:** negotiate the supported legacy MCP protocol ([a99d234](https://github.com/cteic/simply-fpl/commit/a99d234038059972004c25b2b2e0dd621657d13b))

## [0.20.3](https://github.com/cteic/simply-fpl/compare/v0.20.2...v0.20.3) (2026-12-20)


### Bug Fixes

* **ci:** recognise the existing public VAPID fixture ([2d16fbe](https://github.com/cteic/simply-fpl/commit/2d16fbe86c28bd65c29d3f955446460f25f65733))
* **ci:** recognise the existing public VAPID fixture ([c84cba2](https://github.com/cteic/simply-fpl/commit/c84cba22591587fc8d1ede89fc52784c7581a3a2))
* **web:** send support mail to contact@cteic.ie ([e337104](https://github.com/cteic/simply-fpl/commit/e33710492723aaf08cb405785debbc8e58e0cb57))
* **web:** send support mail to contact@cteic.ie ([6465f24](https://github.com/cteic/simply-fpl/commit/6465f24b906051da3c95307559ea8d2b1c7f11d9))

## [0.20.2](https://github.com/cteic/simply-fpl/compare/v0.20.1...v0.20.2) (2026-12-19)


### Bug Fixes

* **features:** only substitute a starter once their match is over ([509bca9](https://github.com/cteic/simply-fpl/commit/509bca95bb8ca4bebc459e9ccd846989a5721078))
* **features:** price What if? in the replay with the replay's own estimator ([184e8c6](https://github.com/cteic/simply-fpl/commit/184e8c6dbba9bc94c55ceb295e51c1604fafc237))
* **features:** rank the replay with the live estimator and its own field ([98099f3](https://github.com/cteic/simply-fpl/commit/98099f381407cd16910e233ef7d3454bd007a4aa))
* **fpl-client:** give the armband to the vice-captain in post-subs picks ([9d83016](https://github.com/cteic/simply-fpl/commit/9d830165843d7dc57a2ef46a38d66095707296b2))
* **fpl-client:** let What if? price a change with the live-rank estimator ([936f0c5](https://github.com/cteic/simply-fpl/commit/936f0c5c2487e20327eac9d4ad4179b755be0dc9))
* **fpl-client:** pass the armband to the vice-captain under Bench Boost ([f7892fd](https://github.com/cteic/simply-fpl/commit/f7892fd3d3a261e4cad08542c9ed62346cbd0425))
* **fpl-client:** substitute a 0-minute starter once his match kicks off ([056179f](https://github.com/cteic/simply-fpl/commit/056179fe238df6dc93db3622179fd5b1eb128b09))
* **fpl-client:** substitute a 0-minute starter once his match kicks off ([41a170b](https://github.com/cteic/simply-fpl/commit/41a170b8be28fe7f8cc7489a7062dc244dc29b48))
* **mobile:** project post-subs points the same way as the post-subs rank ([4fb8953](https://github.com/cteic/simply-fpl/commit/4fb8953f70302d5daf6317c3996b123994ef13cd))
* **ui:** ease the number ticker from the value on screen ([6437be1](https://github.com/cteic/simply-fpl/commit/6437be10a45f0779781a4a706f095ce15623a93a))
* **ui:** keep the rank ticker in step with the figures beside it ([83dd48b](https://github.com/cteic/simply-fpl/commit/83dd48b81429bd1154fa78d91bad24e4a02da7d9))
* **ui:** keep the rank ticker in step with the figures beside it ([cff632d](https://github.com/cteic/simply-fpl/commit/cff632d19a3b99dbb59d0b8cbdd42f5ab7e9865a))
* **ui:** show the target when a ticker skips a finished tween ([9a22ace](https://github.com/cteic/simply-fpl/commit/9a22acee9251b1f18b97938fff5fdfb32712dc4e))
* **ui:** stop the consent banner text collapsing on phones, and finish the sm:column sweep ([96836c5](https://github.com/cteic/simply-fpl/commit/96836c5d4b8d03e60bbb616eac430e52adebc5ea))
* **web:** make the hero and post-subs ranks agree on the live page and the replay ([3e37a96](https://github.com/cteic/simply-fpl/commit/3e37a96f7d91e4301b6cec96a35b23e51d006d43))
* **web:** price What if? with the live-rank curve, not 700 places a point ([6807bad](https://github.com/cteic/simply-fpl/commit/6807bad014d5374dd738d6bc5afbb50bbaacdf6f))
* **web:** price What if? with the same estimator as the live rank ([ed20a68](https://github.com/cteic/simply-fpl/commit/ed20a6836b84948f686d0df69c4220daf592ae9e))
* **web:** rebuild the replay bundle with a recorded field ([35f2d77](https://github.com/cteic/simply-fpl/commit/35f2d77f26f0136179f5d5bc849630200b8c2c9c))

## [0.20.1](https://github.com/cteic/simply-fpl/compare/v0.20.0...v0.20.1) (2026-12-18)


### Bug Fixes

* **security:** replace manager names in the archived mini-league ([df1c475](https://github.com/cteic/simply-fpl/commit/df1c475b3b255499a0c8f0d804a157e1810cf291))
* **ui:** keep the differentials columns side by side and in their own space ([b3d618b](https://github.com/cteic/simply-fpl/commit/b3d618b3cc022bc40bec280dcdf8f7a80f7990a2))
* **ui:** keep the differentials columns side by side and in their own space ([c467ab7](https://github.com/cteic/simply-fpl/commit/c467ab7421c22f905aa3e740f654afb98b515356))
* **web:** drop vs-livefpl screenshots that fail before hydration ([2446918](https://github.com/cteic/simply-fpl/commit/24469184df4f28d691dc535279e14a6ef851e7fd))
* **web:** get the main E2E suite green ([ff44e24](https://github.com/cteic/simply-fpl/commit/ff44e24ec326c703120d331a7aada72394be6a00))
* **web:** keep replay control labels readable on the selected fill ([049083d](https://github.com/cteic/simply-fpl/commit/049083d44560d0ecfbc3e9f08a7ca616c427d37d))
* **web:** keep rivals listed on the board when their picks fail to load ([7f0085d](https://github.com/cteic/simply-fpl/commit/7f0085d763bb93982d6220adf05e4c765364e21d))
* **web:** keep rivals listed on the board when their picks fail to load ([6e977d6](https://github.com/cteic/simply-fpl/commit/6e977d650e51df9917d1c0b09b7bd7640a355fdd))
* **web:** open the league rivals route instead of redirecting home ([db7e493](https://github.com/cteic/simply-fpl/commit/db7e493975ed7504a2dfe85a9a8be216f22f3751))
* **web:** readable replay controls and a what-if panel that comes into view ([0a8ec18](https://github.com/cteic/simply-fpl/commit/0a8ec18d1966645ee144608c6f05f57b2b6b8ba1))
* **web:** replay a synthetic manager's season instead of a real one ([43da014](https://github.com/cteic/simply-fpl/commit/43da0141a30180f0f10150546dd9601c4c693605))
* **web:** replay a synthetic manager's season instead of a real one ([d0b01c5](https://github.com/cteic/simply-fpl/commit/d0b01c51d8641505464f12a423ccf2dd19c96b3c))
* **web:** scroll the what-if panel into view when it opens ([3d822eb](https://github.com/cteic/simply-fpl/commit/3d822eb2f1f7f30eea6a35610395e4640e26a173))
* **worker:** keep serving cohort snapshots after a tier completes its pass ([908875f](https://github.com/cteic/simply-fpl/commit/908875f6350e88f04d345f721a7a06d08f21447f))
* **worker:** keep serving cohort snapshots after a tier completes its pass ([2484edf](https://github.com/cteic/simply-fpl/commit/2484edf178a0c0ffd2d90a3aca0d08b8127fddd2))
* **worker:** keep warmed rival picks alive past the hourly warm cadence ([9dd5b45](https://github.com/cteic/simply-fpl/commit/9dd5b4552ae3a1b1788802de6abbc21d228235c6))
* **worker:** read the live KV mirror and warm live-gameweek picks into their own key ([d7feff1](https://github.com/cteic/simply-fpl/commit/d7feff167926c203c37eee609f02a62df4a07912))
* **worker:** retire fixed picks when the gameweek finishes, and pass finish state from mobile ([85d8a7f](https://github.com/cteic/simply-fpl/commit/85d8a7fef1782e66e52c74b21a11dde9393aac1b))
* **worker:** serve the LiveGwDO KV mirror from the HTTP live fallback ([eba5964](https://github.com/cteic/simply-fpl/commit/eba59645ebb60fe3b56824419ef08a6bde889595))
* **worker:** warm live-gameweek picks into their own key, keep the full response on 60 s ([bbafd73](https://github.com/cteic/simply-fpl/commit/bbafd73bd580beade06e856736e2d4d1419612f3))

## [0.20.0](https://github.com/cteic/simply-fpl/compare/v0.19.0...v0.20.0) (2026-12-17)


### Features

* **ui:** read theme colours from @cteic/tokens roles ([16e1249](https://github.com/cteic/simply-fpl/commit/16e1249d9ea22722f08cf00b214a69d0f50e014a))
* **web:** add match-day log of squad events on live rank ([abecc0d](https://github.com/cteic/simply-fpl/commit/abecc0dd322fb1839e48c24cdcbc884fd8bc7148))
* **worker:** use the Workers Rate Limiting binding for per-IP limits ([3c771eb](https://github.com/cteic/simply-fpl/commit/3c771ebf5a5e6951a468ac96f4e0e6c7a152e156))
* **worker:** use the Workers Rate Limiting binding for per-IP limits ([d880582](https://github.com/cteic/simply-fpl/commit/d880582a0e37f2bc1c2a4d82fd33b7549899e475))


### Bug Fixes

* **test:** flag mismatched matchday scoring revisions ([e9b130b](https://github.com/cteic/simply-fpl/commit/e9b130b3b44233f10925829a48bf3952c8a663cf))

## [0.19.0](https://github.com/cteic/simply-fpl/compare/v0.18.1...v0.19.0) (2026-12-17)


### Features

* **ui:** fold overflowing header links into a More menu ([8d7b3fa](https://github.com/cteic/simply-fpl/commit/8d7b3fa90ce4149319246b674bca5aac83d32aef))
* **ui:** fold overflowing header links into a More menu ([379c5fd](https://github.com/cteic/simply-fpl/commit/379c5fd5f8c7ac1658b4d5cd6973404feaa1c8e4))


### Bug Fixes

* **mobile:** show differentials panel text in the selected language ([c69e73e](https://github.com/cteic/simply-fpl/commit/c69e73e526e1813e24eb63e563d445632ab62d4a))
* **mobile:** stop the differentials panel loading forever when a rival's picks fail ([86b9769](https://github.com/cteic/simply-fpl/commit/86b97691d516c7b4c4da8f6818564aeb90780e31))
* **mobile:** stop the differentials panel loading forever when a rival's picks fail ([6b486de](https://github.com/cteic/simply-fpl/commit/6b486de6c5e76fa76518af147ab281f6bf105489))
* **ui:** drop aria-haspopup from the More button ([0f1a697](https://github.com/cteic/simply-fpl/commit/0f1a697872d5ea7d790d699146d308e3e395ebd2))
* **web:** disclose session replays and IP handling in analytics consent ([efa42c4](https://github.com/cteic/simply-fpl/commit/efa42c4acca1cb59ff4d1cf1e5ac56be18eca8b1))
* **web:** send HSTS on production responses ([5ecb9ad](https://github.com/cteic/simply-fpl/commit/5ecb9adc3a99c9c332581b5073a057a176077e5f))
* **web:** send HSTS on production responses ([0466c1f](https://github.com/cteic/simply-fpl/commit/0466c1fab1a96e52774ab1173decb906b4149aa7))
* **web:** strip FPL IDs from PostHog URLs and make the consent banner accurate ([7766b11](https://github.com/cteic/simply-fpl/commit/7766b11d16ebb2d5b711db166e4068dbf7cc4383))
* **web:** strip FPL IDs from PostHog URLs and make the consent banner accurate ([00bd1f4](https://github.com/cteic/simply-fpl/commit/00bd1f475adfb7f8395e8084a793e1c9adce3bb7))
* **worker:** validate live socket parameters and require internal auth for capture ([3fb0888](https://github.com/cteic/simply-fpl/commit/3fb08882dadf20950f369dd0072b9e713b25ecfb))
* **worker:** validate live socket parameters and require internal auth for capture ([3344fa1](https://github.com/cteic/simply-fpl/commit/3344fa1b3c79c40b9161a509b34a7398a037ae85))

## [0.18.1](https://github.com/cteic/simply-fpl/compare/v0.18.0...v0.18.1) (2026-12-16)


### Bug Fixes

* **features:** compare against a loaded rival and keep own-picks failures generic ([b130c5b](https://github.com/cteic/simply-fpl/commit/b130c5bc77b1ee8d4311f3f4943e8411c9cac75e))
* **features:** stop the planner at the last gameweek of the season ([8121665](https://github.com/cteic/simply-fpl/commit/8121665551ce201296b2727f61fa29129bf6d356))
* **fpl-client:** count missing CBIT live stats as zero in DefCon progress ([a7d310c](https://github.com/cteic/simply-fpl/commit/a7d310ce5e080ae7eb6c31587bda87a3cb3c7801))
* **fpl-client:** count missing CBIT live stats as zero in DefCon progress ([94012f2](https://github.com/cteic/simply-fpl/commit/94012f254341edb343b81628fe688762013904a9))
* **fpl-client:** type the live CBIT stats as optional so the compiler catches missing fields ([aeac9e1](https://github.com/cteic/simply-fpl/commit/aeac9e1c32986c94ad8c2175cb43992df5d31bf5))
* **mobile:** centre native header titles and match the page background ([a94a060](https://github.com/cteic/simply-fpl/commit/a94a06037c68d1bf33513440d39754421ee0e043))
* **mobile:** keep scrolled content out from under the status bar ([ef37258](https://github.com/cteic/simply-fpl/commit/ef372582651b512e30b5b65e4c8733a03a5c7b4e))
* **mobile:** let stacked landing feature cards fill the width ([585d1b6](https://github.com/cteic/simply-fpl/commit/585d1b600df0f31b5c44f60c1abfa36d7911ccee))
* **mobile:** make the theme picker restyle Home and Leagues ([2006015](https://github.com/cteic/simply-fpl/commit/2006015e4cebe3adffee78bfa2f7c51085f3e849))
* **mobile:** make themes work and fix layout defects on iOS and Android ([aa2ffd5](https://github.com/cteic/simply-fpl/commit/aa2ffd588c4baa7c793beaee2299deaa5cc208f4))
* **mobile:** save theme and language under keys SecureStore accepts ([7bc7c30](https://github.com/cteic/simply-fpl/commit/7bc7c30d9e67c0afcfca0bec7ef7e0dcb9990758))
* **security:** catch tagged bodies, search_path resets and re-grants in the rls check ([7d556da](https://github.com/cteic/simply-fpl/commit/7d556da8d40b210eddcaa9cdf51d248d7f1a5e19))
* **security:** pin set_updated_at's search_path and stop clients executing handle_new_user ([ab698bc](https://github.com/cteic/simply-fpl/commit/ab698bce1cde2a1b058326c7c9ef9bc6e22244a6))
* **security:** pin set_updated_at's search_path and stop clients executing handle_new_user ([fc7a3e6](https://github.com/cteic/simply-fpl/commit/fc7a3e625f3dd801d53514ed59c1076c00b78171))
* **ui:** fit dense pitch captions inside each player cell ([bbb5998](https://github.com/cteic/simply-fpl/commit/bbb599870dc3676c0e1c19c80169cdf8f20fc14b))
* **ui:** make theme tokens and animated styles reach the web page ([0f1b610](https://github.com/cteic/simply-fpl/commit/0f1b610d2e61c1cc07f1abaf36fa6c0bf312324f))
* **ui:** make theme tokens and animated styles reach the web page ([f002e88](https://github.com/cteic/simply-fpl/commit/f002e88871a4bd3e73431092048d23611b2d6a61))
* **ui:** raise subtle text contrast to WCAG AA on every theme surface ([034dd09](https://github.com/cteic/simply-fpl/commit/034dd0975785ee1d390b15c67228e5b566504073))
* **ui:** raise subtle text contrast to WCAG AA on every theme surface ([7047fe4](https://github.com/cteic/simply-fpl/commit/7047fe4ae277a62d835c15561118deb1c7e53b10))
* **ui:** use DM Mono for every number and align the YOU row ([f308548](https://github.com/cteic/simply-fpl/commit/f3085480c2b42e12696f1ed911848d69c6dc6371))
* **ui:** use muted text on the locked price badge so it meets AA ([3d5ef01](https://github.com/cteic/simply-fpl/commit/3d5ef015afa98bda902507073bdc990f6cc754df))
* **web:** keep landing hero text white on its dark surface in every theme ([d6c6326](https://github.com/cteic/simply-fpl/commit/d6c6326c020272e24c0b5427b5a3d4c028bc9285))
* **web:** keep rival pick failures out of shared UI ([ea756e8](https://github.com/cteic/simply-fpl/commit/ea756e8d96b0ef1dc7d0eec07a5eef64ec35f904))
* **web:** paint the page body with root theme variables ([764eb83](https://github.com/cteic/simply-fpl/commit/764eb83b5ff3ef69df16616c21b7bcbd135d3b58))
* **web:** stop the differentials card loading forever when a rival's picks fail ([fdb2e2c](https://github.com/cteic/simply-fpl/commit/fdb2e2c1b4ef290ab5a63554d25bfb47ea5856d1))
* **web:** stop the differentials card loading forever when a rival's picks fail ([8eba0c3](https://github.com/cteic/simply-fpl/commit/8eba0c399b1053858f7807196bef4be928e8a5e6))
* **worker:** paginate rivals-warm leagues and cap picks concurrency ([0953434](https://github.com/cteic/simply-fpl/commit/095343485914f9ff7db7567981a3c2a569f00a28))
* **worker:** rate limit snapshot, slim and Frank weekly routes ([e15e855](https://github.com/cteic/simply-fpl/commit/e15e855c233b797fe2768b671811b13ebee21b11))


### Performance Improvements

* **frank:** answer at low effort and drop the prompt-cache markers ([8713bfb](https://github.com/cteic/simply-fpl/commit/8713bfbe92bf4a8da1cb91c2bdd7d28a403f5ea1))
* **frank:** answer at low effort and drop the prompt-cache markers ([57580b3](https://github.com/cteic/simply-fpl/commit/57580b3fc55220b54df5a3349b03f026b5259704))

## [0.18.0](https://github.com/cteic/simply-fpl/compare/v0.17.0...v0.18.0) (2026-12-12)


### Features

* **fpl-client:** build and settle match-day prediction rounds ([1cb47ba](https://github.com/cteic/simply-fpl/commit/1cb47ba144c67a9fddfe30e6a273067c6c1ea010))


### Bug Fixes

* **fpl-client:** pair each named player with their own gameweek ([f338c3f](https://github.com/cteic/simply-fpl/commit/f338c3f0eb0e4144ff4c817cfb5e89c9e559fa0a))

## [0.17.0](https://github.com/cteic/simply-fpl/compare/v0.16.0...v0.17.0) (2026-12-12)


### Features

* capture the 2026-27 season through gameweek 14 ([#566](https://github.com/cteic/simply-fpl/issues/566)) ([abf5bc9](https://github.com/cteic/simply-fpl/commit/abf5bc9a29831b43ab85cc2e3022a54e1c1fc1b4))
* enable React Compiler in web and mobile ([#521](https://github.com/cteic/simply-fpl/issues/521)) ([3fb03c3](https://github.com/cteic/simply-fpl/commit/3fb03c38eb44dc060ee10dfba91a7f7057649773))
* **features:** add useRivalDossier with tier gating ([19fa8af](https://github.com/cteic/simply-fpl/commit/19fa8af389074f6e64c1af215598d7ddcbd79d40))
* **fpl-client:** add getEntryTransfers and validate entry history ([f7fd559](https://github.com/cteic/simply-fpl/commit/f7fd559d30aaa20ecc4b70b35074761247abeeda))
* **fpl-client:** add getRivalProfile ([277a243](https://github.com/cteic/simply-fpl/commit/277a2434f907aa76ad1cecb45497597abb6e775b))
* **fpl-client:** add rival profile, captain prediction and archive backtest ([5b9d90d](https://github.com/cteic/simply-fpl/commit/5b9d90d8ca16faa14cd3a784ea7f768e317349a5))
* **fpl-client:** add season-archive retrieval with a measured eval ([290d43e](https://github.com/cteic/simply-fpl/commit/290d43e9a71a8e165b9e7a36df86c581656bce79))
* **fpl-client:** computeHeadToHead gap and swings (RFC 009 PR 1) ([#562](https://github.com/cteic/simply-fpl/issues/562)) ([69a63d1](https://github.com/cteic/simply-fpl/commit/69a63d13ff4950591f8b76185022144030cc802b))
* **fpl-client:** rival profile, captain prediction and entry transfers ([db358b4](https://github.com/cteic/simply-fpl/commit/db358b4c7268cadb74ad4a214384ef9d6702fb72))
* **frank:** ground Frank's answers in retrieved season data ([3ab943c](https://github.com/cteic/simply-fpl/commit/3ab943cc32a4884f6006b27509b90e03af56dd2c))
* land the work stranded after [#509](https://github.com/cteic/simply-fpl/issues/509), fit the squad above the fold, and cap Frank's spend ([#512](https://github.com/cteic/simply-fpl/issues/512)) ([5c46830](https://github.com/cteic/simply-fpl/commit/5c468305021516126c14cbcad5f168af396181f7))
* **mobile:** upgrade to Expo SDK 58 and React 19 ([#502](https://github.com/cteic/simply-fpl/issues/502)) ([d2d5743](https://github.com/cteic/simply-fpl/commit/d2d5743467f42e58fa078370ed51f3bb4e91be14))
* read live rank and price changes from FPL's own published data ([#509](https://github.com/cteic/simply-fpl/issues/509)) ([d5a85e2](https://github.com/cteic/simply-fpl/commit/d5a85e2b4904df4e641c101cad0930a31594c68a))
* rival profile route, client method and useRivalDossier ([7d23c12](https://github.com/cteic/simply-fpl/commit/7d23c12693091ed990931ec12a8fe18ec8b87124))
* **web:** expose season retrieval as an MCP tool ([3fc57b5](https://github.com/cteic/simply-fpl/commit/3fc57b509c2f8f08bf1f936ce3718dde071d653a)), closes [#388](https://github.com/cteic/simply-fpl/issues/388)
* **web:** ground Frank's answers in retrieved season facts ([bf9f5b9](https://github.com/cteic/simply-fpl/commit/bf9f5b939ec790e39c33f2e1c23486d2f85480de)), closes [#388](https://github.com/cteic/simply-fpl/issues/388)
* **worker:** add GET /rival-profile/{entryId} ([e7293e8](https://github.com/cteic/simply-fpl/commit/e7293e8bedb84e544e9c73a27995cea18e9252c1))
* **worker:** serve retrieval over the archived season ([4449192](https://github.com/cteic/simply-fpl/commit/4449192c889b459795ab21ff7aa08adad6c808f5))


### Bug Fixes

* address review findings on the rival profile route ([ce8aa25](https://github.com/cteic/simply-fpl/commit/ce8aa253e11d891d95ae1365e18e77802f60516d))
* address second review round on the rival profile route ([a09fcfd](https://github.com/cteic/simply-fpl/commit/a09fcfd8e47f60b558e85546a576f6a0eca52541))
* address the review findings left open on [#512](https://github.com/cteic/simply-fpl/issues/512) ([#516](https://github.com/cteic/simply-fpl/issues/516)) ([13637a5](https://github.com/cteic/simply-fpl/commit/13637a52df424a6e997794d132a0791dfa4e2acd))
* billing, security and notification bugs from a full code review ([#497](https://github.com/cteic/simply-fpl/issues/497)) ([000bbd3](https://github.com/cteic/simply-fpl/commit/000bbd362b9a188a8533af854bc61293dfdea62f))
* **ci:** ignore nested agent worktrees and .agents scaffolding in the format check ([#584](https://github.com/cteic/simply-fpl/issues/584)) ([3789329](https://github.com/cteic/simply-fpl/commit/378932952a790831c6252ed7a01708aca69cc234))
* **ci:** preserve existing release sync branches ([1f5700f](https://github.com/cteic/simply-fpl/commit/1f5700fd2b91117576b0b32e661ddfb51f122bb6))
* **ci:** restore the bundle-size caller lost when [#518](https://github.com/cteic/simply-fpl/issues/518) merged over [#519](https://github.com/cteic/simply-fpl/issues/519) ([1d46229](https://github.com/cteic/simply-fpl/commit/1d4622935fc190570e5caea3db9b8a07c5b2917a))
* **ci:** restore the second gitleaks fingerprint for the VAPID fixture ([#524](https://github.com/cteic/simply-fpl/issues/524)) ([1b1687e](https://github.com/cteic/simply-fpl/commit/1b1687e10b07ef7a5faa6b0010c7eb49852e8e55))
* **ci:** restore the three red checks on dev ([4fce3d7](https://github.com/cteic/simply-fpl/commit/4fce3d7eb3aedc174877018c2d2ec407338b5e9d))
* **deps:** clear high and critical audit findings and gate PRs on the audit ([#575](https://github.com/cteic/simply-fpl/issues/575)) ([7e7fb75](https://github.com/cteic/simply-fpl/commit/7e7fb75c091b4c14a901209c6884e78ac4a11cce))
* **features:** keep the free dossier slot when storage writes fail ([6a6001d](https://github.com/cteic/simply-fpl/commit/6a6001d37a838409bf2d1760d2a5a50049cd56fa))
* **features:** stop estimating live rank once the gameweek has finished ([#503](https://github.com/cteic/simply-fpl/issues/503)) ([46178fc](https://github.com/cteic/simply-fpl/commit/46178fc200e3753c5c9a015326aa16b93c5ff3fa))
* **fpl-client:** address the CodeRabbit review on the retrieval layer ([9556fd1](https://github.com/cteic/simply-fpl/commit/9556fd126de9fdff0a2269009391378c249bfe4d))
* **fpl-client:** correct the live-rank denominator, and measure the estimator that actually ships ([#508](https://github.com/cteic/simply-fpl/issues/508)) ([0631791](https://github.com/cteic/simply-fpl/commit/06317911c2ee039fac5cc6941423a2ae21f00981))
* **fpl-client:** reject history rows without bench points ([710f16b](https://github.com/cteic/simply-fpl/commit/710f16b23bc3ef6472ad14c6e0be71f4a622465f))
* **fpl-client:** tell the model the archive stops at 2025-26 ([655948d](https://github.com/cteic/simply-fpl/commit/655948d0d4640cf80b11887239e66850486027d1))
* **frank:** return no facts for a question only about an unrecorded statistic ([376d2a7](https://github.com/cteic/simply-fpl/commit/376d2a794b75b1d5d4d7d2c0a2c81a6c89a0dfb8))
* **mobile:** move pushed screens out of the tab navigator ([#555](https://github.com/cteic/simply-fpl/issues/555)) ([3bc314c](https://github.com/cteic/simply-fpl/commit/3bc314c42577fb5af8f6c59ceca465fd0a0b07b5))
* restore the threats view error state and budgets lost when [#521](https://github.com/cteic/simply-fpl/issues/521) merged early ([#522](https://github.com/cteic/simply-fpl/issues/522)) ([cc95dc2](https://github.com/cteic/simply-fpl/commit/cc95dc2bff98d82e058311add4d601cd1d67ca3b))
* **ui:** give the planner a fixture-ticker layout on native ([#505](https://github.com/cteic/simply-fpl/issues/505)) ([e99a685](https://github.com/cteic/simply-fpl/commit/e99a685ce965af9a87aa13da420c45c00bc1a6fc))
* **ui:** keep the skeleton shimmer gradient off native ([#578](https://github.com/cteic/simply-fpl/issues/578)) ([63c2662](https://github.com/cteic/simply-fpl/commit/63c266261a4cc7caac15c0c73f8bf1984e2df979))
* **web:** import the no-evidence text without loading the season index ([f53bd1e](https://github.com/cteic/simply-fpl/commit/f53bd1eca589fe22a9c2a64917ffce004eaeece7))
* **worker:** cache in-progress entry picks for 60 seconds ([801cf16](https://github.com/cteic/simply-fpl/commit/801cf1697fc701b9e52726e658b06e7a937bcb4e))
* **worker:** reject a bootstrap player with no chance of playing ([d8d04db](https://github.com/cteic/simply-fpl/commit/d8d04dbe2f9872c479ccb93c1d2f0ce074b6d53f))


### Performance Improvements

* **ci:** refresh the git index after checkout in Turbo workflows ([#518](https://github.com/cteic/simply-fpl/issues/518)) ([53908f1](https://github.com/cteic/simply-fpl/commit/53908f1119257760e4f3e7a9a0eaca879e56ed76))
* **ci:** refresh the git index before timing builds ([#515](https://github.com/cteic/simply-fpl/issues/515)) ([503f204](https://github.com/cteic/simply-fpl/commit/503f204c0b826bc8ce244c45569fd32bfc6ab0bb))
* **frank:** move Frank and news summaries to Claude Haiku 5.5 ([#507](https://github.com/cteic/simply-fpl/issues/507)) ([01e46bc](https://github.com/cteic/simply-fpl/commit/01e46bc347cc6d6cc432bc2dbd5efa04c6df9ec0))
* **web:** paint the h2h state from the server HTML, and measure Lighthouse with real throttling ([4a816c6](https://github.com/cteic/simply-fpl/commit/4a816c69a6dcb7296bddcd3e33858e9ad556655b))
* **web:** paint the head-to-head state from the server HTML ([dfb9f17](https://github.com/cteic/simply-fpl/commit/dfb9f17eb2af1f936b8a05936e3ba0d7820a7fa4))
* **web:** render the home hero on the server so it paints with the HTML ([#514](https://github.com/cteic/simply-fpl/issues/514)) ([1d947d4](https://github.com/cteic/simply-fpl/commit/1d947d47ac582c9cf1f6326c25f8a75bc7868ad5))
