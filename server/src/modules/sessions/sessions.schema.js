import { z } from 'zod';
import { dateTimeField, optionalText, textField, wholeNumber } from '../../utils/fields.js';

export const sessionSchema = z.object({
  title: textField('session title', 3, 200),
  speaker: optionalText('speaker', 150),
  description: optionalText('description', 5000),
  room_id: wholeNumber('Choose a room.', 4294967295),
  start_time: dateTimeField,
  end_time: dateTimeField,
  seat_limit: wholeNumber('Enter a seat limit of at least 1.'),
});
