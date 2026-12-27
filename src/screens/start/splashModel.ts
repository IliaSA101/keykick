/**
 * Модель карточек игроков титульной заставки `#/` (072 Т36, макет П17 Э9.01–02).
 * Реэкспортирует общую модель `app/players/cards.ts`, чтобы не дублировать логику между `#/` и `#/who`.
 */
export {
  buildPlayerCards as buildSplashCards,
  pickActivePlayer as pickSplashPlayer,
  type PlayerCard as SplashPlayerCard,
} from '../../app/players/cards';
