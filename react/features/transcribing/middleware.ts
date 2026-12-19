import MiddlewareRegistry from '../base/redux/MiddlewareRegistry';
import { showErrorNotification } from '../notifications/actions';
import { maybeNotifyRecordingStart, maybeNotifyRecordingStop } from '../recording/middleware';
import { SET_REQUESTING_SUBTITLES } from '../subtitles/actionTypes';
import { setSubtitlesError } from '../subtitles/actions.any';

import { TRANSCRIBER_LEFT } from './actionTypes';
import { transcriptionStopRequested } from './actions';
import './subscriber';

/**
 * Implements the middleware of the feature transcribing.
 *
 * @param {Store} store - The redux store.
 * @returns {Function}
 */
MiddlewareRegistry.register(({ dispatch, getState }) => next => action => {
    switch (action.type) {
    case TRANSCRIBER_LEFT: {
        if (action.abruptly) {
            // When transcription is intentionally stopped, Jigasi can exit the MUC
            // before its final OFF presence is processed locally. By then the stop
            // intent may already be cleared once metadata flips isTranscribingEnabled
            // to false, so check both the intent and the room metadata.
            const state = getState();
            const lastStopRequestedAt = state['features/transcribing'].lastStopRequestedAt;
            const recentIntentionalStop = typeof lastStopRequestedAt === 'number'
                && Date.now() - lastStopRequestedAt < 10_000;
            const intentionalStop = Boolean(state['features/recording'].stopRecordingIntent?.transcription)
                || state['features/base/conference'].metadata?.recording?.isTranscribingEnabled === false
                || recentIntentionalStop;

            if (!intentionalStop) {
                dispatch(showErrorNotification({
                    titleKey: 'transcribing.failed'
                }));
            }

            // TRANSCRIBER_LEFT resets subtitles state to default (_hasError: false).
            // If we're in the coordinated start flow, we need _hasError = true
            // so maybeNotifyRecordingStart sees transcription as resolved-failed.
            const startIntent = getState()['features/recording'].startRecordingIntent;

            if (startIntent) {
                dispatch(setSubtitlesError(true));
                maybeNotifyRecordingStart(dispatch, getState);
            }

            // If we're in the coordinated stop flow, the transcriber leaving is
            // the transcription resolution — re-evaluate.
            const stopIntent = getState()['features/recording'].stopRecordingIntent;

            if (stopIntent) {
                maybeNotifyRecordingStop(dispatch, getState);
            }
        }
        break;
    }
    case SET_REQUESTING_SUBTITLES:
        if (action.enabled === false) {
            dispatch(transcriptionStopRequested(Date.now()));
        }
        break;
    }

    return next(action);
});
