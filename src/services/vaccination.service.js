import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Generate vaccination schedule for a child based on WHO guidelines.
 * Calculates scheduled dates from child's DOB + vaccine age offset.
 */
export async function generateVaccinationSchedule(child) {
  const vaccines = await prisma.vaccineSchedule.findMany({
    orderBy: { ageWeeks: 'asc' },
  });

  const now = new Date();
  const logs = [];

  for (const vaccine of vaccines) {
    const scheduledDate = new Date(child.dob);
    scheduledDate.setDate(scheduledDate.getDate() + vaccine.ageWeeks * 7);

    // Determine initial status
    let status = 'PENDING';
    if (scheduledDate < now) {
      status = 'OVERDUE';
    }

    logs.push({
      childId: child.id,
      vaccineScheduleId: vaccine.id,
      scheduledDate,
      status,
    });
  }

  // Bulk insert, skip conflicts (if schedule was already generated)
  await prisma.vaccinationLog.createMany({
    data: logs,
    skipDuplicates: true,
  });

  return logs;
}

/**
 * Mark a vaccination as done
 */
export async function markVaccineDone(logId, data) {
  return prisma.vaccinationLog.update({
    where: { id: logId },
    data: {
      status: 'DONE',
      administeredDate: data.administeredDate,
      administeredBy: data.administeredBy,
      clinic: data.clinic,
      batchNumber: data.batchNumber,
      notes: data.notes,
    },
    include: { vaccineSchedule: true },
  });
}

/**
 * Get upcoming vaccinations for a list of children within N days
 */
export async function getUpcomingVaccines(childIds, daysAhead = 30) {
  const now = new Date();
  const future = new Date();
  future.setDate(future.getDate() + daysAhead);

  return prisma.vaccinationLog.findMany({
    where: {
      childId: { in: childIds },
      status: 'PENDING',
      scheduledDate: { gte: now, lte: future },
    },
    include: {
      vaccineSchedule: true,
      child: { select: { id: true, name: true } },
    },
    orderBy: { scheduledDate: 'asc' },
  });
}

/**
 * Sync overdue status — called by the scheduler daily
 */
export async function syncOverdueStatuses() {
  const now = new Date();
  const result = await prisma.vaccinationLog.updateMany({
    where: {
      status: 'PENDING',
      scheduledDate: { lt: now },
    },
    data: { status: 'OVERDUE' },
  });
  return result.count;
}

/**
 * Get vaccinations due in exactly N days (for reminders)
 */
export async function getVaccinationsDueInDays(days) {
  const start = new Date();
  start.setDate(start.getDate() + days);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setHours(23, 59, 59, 999);

  return prisma.vaccinationLog.findMany({
    where: {
      status: 'PENDING',
      scheduledDate: { gte: start, lte: end },
    },
    include: {
      vaccineSchedule: true,
      child: {
        include: {
          user: { select: { id: true, email: true, name: true } },
        },
      },
    },
  });
}

/**
 * Get all overdue vaccinations (for overdue alerts)
 */
export async function getAllOverdueVaccinations() {
  return prisma.vaccinationLog.findMany({
    where: { status: 'OVERDUE' },
    include: {
      vaccineSchedule: true,
      child: {
        include: {
          user: { select: { id: true, email: true, name: true } },
        },
      },
    },
  });
}
