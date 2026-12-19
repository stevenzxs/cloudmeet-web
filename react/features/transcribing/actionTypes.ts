/**
 * The type of Redux action triggering storage of participantId of transcriber,
 * so that it can later be kicked
 *
 * {
 *     type: TRANSCRIBER_JOINED,
 *     participantId: String
 * }
 * @private
 */
export const TRANSCRIBER_JOINED = 'TRANSCRIBER_JOINED';

/**
 * The type of Redux action signalling that the transcriber has left
 *
 * {
 *     type: TRANSCRIBER_LEFT,
 *     participantId: String
 * }
 * @private
 */
export const TRANSCRIBER_LEFT = 'TRANSCRIBER_LEFT';

/**
 * Records the timestamp of the latest intentional transcription stop request,
 * so a slow Jigasi exit after a rapid close/reopen is not mistaken for a crash.
 */
export const TRANSCRIPTION_STOP_REQUESTED = 'TRANSCRIPTION_STOP_REQUESTED';
