import { Queue } from "bullmq";

export const emailQueue = new Queue("emailQueue", {
  connection: {
    host: "127.0.0.1",
    port: 6379,
  },
});

export async function addTestEmailJob() {
  await emailQueue.add("test-email", {
    to: "riya@gmail.com",
    subject: "Test Email Job",
    message: "BullMQ is working",
  });
}

addTestEmailJob();