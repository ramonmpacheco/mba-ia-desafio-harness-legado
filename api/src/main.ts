import { env } from './config/env'
import { createApp } from './http/app'
import { attachmentRepository } from './repositories/attachment-repository'
import { checkDatabase, getTicketStats } from './repositories/database-status'
import { replyRepository } from './repositories/reply-repository'
import { ticketRepository } from './repositories/ticket-repository'
import { userRepository } from './repositories/user-repository'
import { AttachmentService } from './services/attachment-service'
import { AuthService } from './services/auth-service'
import { TicketService } from './services/ticket-service'

const tickets = new TicketService(ticketRepository, replyRepository)
const attachments = new AttachmentService(attachmentRepository, tickets)
const auth = new AuthService(userRepository)
const app = createApp(auth, tickets, attachments, checkDatabase, getTicketStats)

app.listen(env.port, () => {
  console.log(`API rodando em http://localhost:${env.port}`)
})
