# The usual page check: the main path through the game, on a computer and a phone.
function Get-ById($id) { "document.getElementById('$id')" }
$state = 'JSON.stringify([difficulty, isEndless, level, position, rocks, health, round])'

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

# Endless mode on a phone
Set-Phone
[void](Get-Js 'writeSaved(MET_KEY, Object.keys(ENEMY_TYPES)); showHome()')
Save-Shot 'phone-start'
Send-Tap (Get-ById 'start-endless')
Assert-Js 'endless mode starts' 'isEndless && canPlayerAct()'
Assert-Js 'the attacks fit on a small phone' 'attacksEl.getBoundingClientRect().bottom <= innerHeight'
Assert-Js 'nothing is wider than the screen' 'document.documentElement.scrollWidth <= innerWidth'
$before = Get-Js 'JSON.stringify(position.player)'
[void](Get-Js 'window.goal = reachableTiles("player").find((tile) => tile.steps === 1)')
Send-Tap 'tileElement(goal)'
Assert-Js 'the first tap only previews' "JSON.stringify(position.player) === '$before' && !hasMoved"
Save-Shot 'phone-endless'
Send-Tap 'tileElement(goal)'
Assert-Js 'the second tap moves' 'sameTile(position.player, goal)'
