# The usual page check: the main path through the game, on a computer and a phone.
function Get-ById($id) { "document.getElementById('$id')" }
$state = 'JSON.stringify([level, position, rocks, health, round])'

Assert-Js 'opens on the start page' '!homeEl.hidden && gameEl.hidden && continueEl.hidden'
Save-Shot 'start'

# The tutorial, up to its second pop-up
Send-Click (Get-ById 'start-tutorial'); Wait-Js 'popupEl.open'
Assert-Js 'tutorial opens with a pop-up' 'isTutorial && hint === "move"'
Save-Shot 'tutorial'
Close-Popup
Send-Click 'tileElement({ row: 7, col: 4 })'; Wait-Js 'popupEl.open'
Assert-Js 'moving brings up the next pop-up' 'hint === "attack"'
Close-Popup
Send-Click (Get-ById 'leave-tutorial')
Assert-Js 'leaving goes to the start page' '!homeEl.hidden && continueEl.hidden'

# A run: a turn, restarting during an enemy's turn, quitting, and reloading
Send-Click (Get-ById 'start')
Assert-Js 'a new enemy is introduced' 'popupEl.open && !isTutorial'
Close-Popup
Send-Click 'endTurnEl'; Start-Sleep -Milliseconds 300
Send-Click (Get-ById 'menu-button'); Send-Click (Get-ById 'restart-run'); Start-Sleep -Milliseconds 1500
Assert-Js 'restart during an enemy turn is clean' 'round === 1 && canPlayerAct() && !popupEl.open'
Send-Click 'endTurnEl'; Wait-Js 'canPlayerAct()'
Save-Shot 'run'
$before = Get-Js $state
Send-Click (Get-ById 'menu-button'); Send-Click (Get-ById 'quit-run')
Assert-Js 'quit keeps the run' '!homeEl.hidden && !continueEl.hidden'
Update-Page
Send-Click 'continueEl'
if ((Get-Js $state) -eq $before) { 'PASS a reload keeps the run' } else { $script:failed++; 'FAIL a reload keeps the run' }

# The chapter pop-up
[void](Get-Js 'writeSaved(MET_KEY, [...Object.keys(ENEMY_TYPES), "river"]); ownedUpgrades = ["blade", "leap", "leap", "boots", "cleave"]; buildHero(); startLevel(5); enemyIds().forEach((id) => (health[id] = 0)); checkLevelOver()')
Wait-Js 'popupEl.open'
Assert-Js 'defeating the dragon completes the chapter' 'document.getElementById("popup-title").textContent.includes("Chapter 1 complete")'
Save-Shot 'chapter'
Close-Popup
Send-Click 'upgradesEl.children[0]'
Assert-Js 'the run goes on to level 7' 'levelIndex === 6 && canPlayerAct()'

# On a phone
Set-Phone
[void](Get-Js 'showHome()')
Save-Shot 'phone-start'
Assert-Js 'the start page fits its width' 'document.documentElement.scrollWidth <= innerWidth'

# Starting from the second chapter, which the dragon unlocked
Send-Tap (Get-ById 'start'); Start-Sleep -Milliseconds 800
Assert-Js 'chapter 2 starts with builds to choose' 'outcome === "drafting" && startIndex === 6'
Assert-Js 'the builds fit on a small phone' 'upgradesEl.getBoundingClientRect().bottom <= innerHeight'
Save-Shot 'phone-draft'
$before = Get-Js 'JSON.stringify(buildChoices)'
Update-Page
Send-Tap 'continueEl'; Start-Sleep -Milliseconds 800
Assert-Js 'a reload keeps the same builds' "JSON.stringify(buildChoices) === '$before'"
[void](Get-Js 'startIndex = 24; startDraft()'); Start-Sleep -Milliseconds 800
Assert-Js 'big builds fit as well' 'upgradesEl.getBoundingClientRect().bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth'
Save-Shot 'phone-draft-late'
[void](Get-Js 'startIndex = 6; startDraft()'); Start-Sleep -Milliseconds 800
Send-Tap 'upgradesEl.children[0]'; Start-Sleep -Milliseconds 800
Assert-Js 'one tap and level 7 begins' 'levelIndex === 6 && canPlayerAct() && ownedUpgrades.length === 6'

# And from the first
[void](Get-Js 'showHome(); chapterEl.value = 1; chapterEl.dispatchEvent(new Event("change"))')
Send-Tap (Get-ById 'start')
Assert-Js 'a run starts on a phone' 'levelIndex === 0 && canPlayerAct()'
Assert-Js 'the attacks fit on a small phone' 'attacksEl.getBoundingClientRect().bottom <= innerHeight'
Assert-Js 'nothing is wider than the screen' 'document.documentElement.scrollWidth <= innerWidth'
$before = Get-Js 'JSON.stringify(position.player)'
[void](Get-Js 'window.goal = reachableTiles("player").find((tile) => tile.steps === 1)')
Send-Tap 'tileElement(goal)'
Assert-Js 'the first tap only previews' "JSON.stringify(position.player) === '$before' && !hasMoved"
Save-Shot 'phone-run'
Send-Tap 'tileElement(goal)'
Assert-Js 'the second tap moves' 'sameTile(position.player, goal)'

# Ambush and Slip Away
[void](Get-Js 'startRun(); ownedUpgrades = ["ambush", "slipAway", "leap"]; buildHero(); startLevel(2); rocks = []; position.player = { row: 9, col: 4 }; position.goblin1 = { row: 9, col: 5 }; targetId = "goblin1"; render()')
Save-Shot 'phone-ambush'
Assert-Js 'the attacks fit with ambush ready' 'attacksEl.getBoundingClientRect().bottom <= innerHeight'
Send-Tap 'attacksEl.children[0]'; Wait-Js 'isSlipping'
Assert-Js 'slipping away after a kill' 'isSlipping && statusEl.textContent.includes("Slip away")'
Save-Shot 'phone-slip'

# Late in a run, with every kind of upgrade
[void](Get-Js 'saveRecords({ bestLevel: 13 }); startRun(3); buildChoices = [{ id: "skyHunter", upgrades: ["leap", "vampire", "cleave", "knockback", "boots", "steady", "longShot", "blade", "blade", "vitality", "vitality", "leap", "ambush", "slipAway"] }]; chooseBuild(0)')
Assert-Js 'the attacks still fit with many upgrades' 'levelIndex === 12 && attacksEl.children.length === 3 && attacksEl.getBoundingClientRect().bottom <= innerHeight'
Save-Shot 'phone-late'
