import { z } from 'zod';
import { dateField, dateTimeField, optionalText, textField, wholeNumber } from '../../utils/fields.js';

export const roomSchema = z.object({
  name: textField('room name', 1, 100),
  capacity: wholeNumber('Enter a capacity of at least 1.'),
});

const fields = {
  title: textField('event title', 3, 200),
  description: optionalText('description', 5000),
  venue: textField('venue', 2, 255),
  start_date: dateField,
  end_date: dateField,
  registration_deadline: z.union([z.literal('').transform(() => null), z.null(), dateTimeField]).optional(),
  contact_email: z.string('Enter a contact email.').trim().toLowerCase().max(150).pipe(z.email('Enter a valid email.')),
  extra_info: optionalText('extra information', 1000),
};

function checkDates(event, ctx) {
  if (event.end_date < event.start_date) {
    ctx.addIssue({ code: 'custom', path: ['end_date'], message: 'The end date cannot be before the start date.' });
  }
  if (event.registration_deadline && event.registration_deadline.slice(0, 10) > event.end_date) {
    ctx.addIssue({ code: 'custom', path: ['registration_deadline'], message: 'The deadline cannot be after the event ends.' });
  }
}

export const updateEventSchema = z.object(fields).superRefine(checkDates);
export const createEventSchema = z
  .object({ ...fields, rooms: z.array(roomSchema).max(50, 'Too many rooms.').default([]) })
  .superRefine(checkDates);

export const statusSchema = z.object({ status: z.enum(['draft', 'published', 'closed'], 'Choose a status.') });
