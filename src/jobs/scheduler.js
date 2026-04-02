import cron from 'node-cron';
import { PrismaClient } from '@prisma/client';
import {
  syncOverdueStatuses,
  getVaccinationsDueInDays,
} from '../services/vaccination.service.js';
import {
  sendVaccinationReminder,
  sendOverdueAlert,
} from '../services/email.service.js';

const prisma = new PrismaClient();

/**
 * Send reminders for vaccinations due in N days.
 * Tracks sent notifications to avoid duplicates.
 */
async function sendRemindersForDaysAhead(days) {
  const notificationType =
    days === 7 ? 'REMINDER_7_DAYS' : days === 3 ? 'REMINDER_3_DAYS' : 'REMINDER_1_DAY';

  const vaccinations = await getVaccinationsDueInDays(days);
  console.log(`[Scheduler] Found ${vaccinations.length} vaccination(s) due in ${days} days`);

  // Group by user → child
  const grouped = new Map();
  for (const v of vaccinations) {
    const userId = v.child.user.id;
    const childId = v.childId;
    const key = `${userId}::${childId}`;

    if (!grouped.has(key)) {
      grouped.set(key, {
        user: v.child.user,
        child: { id: v.childId, name: v.child.name },
        vaccinations: [],
      });
    }

    // Check if this notification was already sent
    const alreadySent = await prisma.notificationQueue.findFirst({
      where: {
        userId,
        childId,
        type: notificationType,
        vaccineName: v.vaccineSchedule.name,
        dueDate: v.scheduledDate,
        status: 'SENT',
      },
    });

    if (!alreadySent) {
      grouped.get(key).vaccinations.push({
        childId: v.childId,
        vaccineName: v.vaccineSchedule.name,
        dueDate: v.scheduledDate,
        diseases: v.vaccineSchedule.diseases,
      });

      // Queue the notification
      await prisma.notificationQueue.create({
        data: {
          userId,
          childId,
          type: notificationType,
          vaccineName: v.vaccineSchedule.name,
          dueDate: v.scheduledDate,
          status: 'PENDING',
        },
      });
    }
  }

  // Send grouped emails
  for (const [, data] of grouped) {
    if (data.vaccinations.length === 0) continue;

    try {
      await sendVaccinationReminder(
        data.user.email,
        data.user.name,
        data.child.name,
        data.vaccinations,
        days
      );

      // Mark as sent
      await prisma.notificationQueue.updateMany({
        where: {
          userId: data.user.id,
          childId: data.child.id,
          type: notificationType,
          status: 'PENDING',
        },
        data: { status: 'SENT', sentAt: new Date() },
      });

      console.log(`[Scheduler] Sent ${days}-day reminder to ${data.user.email} for ${data.child.name}`);
    } catch (err) {
      console.error(`[Scheduler] Failed to send reminder to ${data.user.email}:`, err.message);

      await prisma.notificationQueue.updateMany({
        where: {
          userId: data.user.id,
          childId: data.child.id,
          type: notificationType,
          status: 'PENDING',
        },
        data: { status: 'FAILED' },
      });
    }
  }
}

/**
 * Send overdue alerts — once per week per overdue vaccine
 */
async function sendOverdueAlerts() {
  const overdueVaccinations = await prisma.vaccinationLog.findMany({
    where: { status: 'OVERDUE' },
    include: {
      vaccineSchedule: true,
      child: {
        include: { user: { select: { id: true, email: true, name: true } } },
      },
    },
  });

  if (overdueVaccinations.length === 0) return;

  const grouped = new Map();
  for (const v of overdueVaccinations) {
    const userId = v.child.user.id;
    const childId = v.childId;
    const key = `${userId}::${childId}`;

    if (!grouped.has(key)) {
      grouped.set(key, {
        user: v.child.user,
        child: { id: v.childId, name: v.child.name },
        vaccinations: [],
      });
    }

    // Only alert once per 7 days per vaccine
    const recentAlert = await prisma.notificationQueue.findFirst({
      where: {
        userId,
        childId,
        type: 'OVERDUE',
        vaccineName: v.vaccineSchedule.name,
        sentAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        status: 'SENT',
      },
    });

    if (!recentAlert) {
      grouped.get(key).vaccinations.push({
        childId: v.childId,
        vaccineName: v.vaccineSchedule.name,
        scheduledDate: v.scheduledDate,
        diseases: v.vaccineSchedule.diseases,
      });
    }
  }

  for (const [, data] of grouped) {
    if (data.vaccinations.length === 0) continue;

    try {
      await sendOverdueAlert(data.user.email, data.user.name, data.child.name, data.vaccinations);

      for (const v of data.vaccinations) {
        await prisma.notificationQueue.create({
          data: {
            userId: data.user.id,
            childId: data.child.id,
            type: 'OVERDUE',
            vaccineName: v.vaccineName,
            dueDate: v.scheduledDate,
            status: 'SENT',
            sentAt: new Date(),
          },
        });
      }

      console.log(`[Scheduler] Sent overdue alert to ${data.user.email} for ${data.child.name}`);
    } catch (err) {
      console.error(`[Scheduler] Failed to send overdue alert:`, err.message);
    }
  }
}

export function startScheduler() {
  // Run every day at 8:00 AM
  cron.schedule('0 8 * * *', async () => {
    console.log('[Scheduler] Running daily vaccination check...');

    // 1. Sync overdue statuses
    const overdueCount = await syncOverdueStatuses();
    console.log(`[Scheduler] Marked ${overdueCount} vaccination(s) as overdue`);

    // 2. Send reminders
    await sendRemindersForDaysAhead(7);
    await sendRemindersForDaysAhead(3);
    await sendRemindersForDaysAhead(1);

    // 3. Send overdue alerts (every Monday)
    const today = new Date();
    if (today.getDay() === 1) {
      // Monday
      await sendOverdueAlerts();
    }

    console.log('[Scheduler] Daily check complete.');
  });

  console.log('[Scheduler] Cron jobs registered. Reminders will fire at 8:00 AM daily.');
}
