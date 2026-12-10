import { describe, expect, it } from 'vitest'
import { ServiceError } from '../domain/service-error'
import type { CurrentUser, Ticket } from '../domain/ticket'
import type { AttachmentRepository } from '../repositories/attachment-repository'
import { AttachmentService } from './attachment-service'

const ticket: Ticket = {
  id: 't1',
  customerId: 'c1',
  title: 'Dúvida sobre cadastro',
  description: 'Não consigo salvar meu cadastro',
  status: 'open',
  category: null,
  priority: null,
  triageStatus: 'pending',
  assigneeId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
}

const tickets = {
  async getById(user: CurrentUser, id: string) {
    if (id !== ticket.id || (user.role === 'customer' && user.id !== ticket.customerId)) {
      throw new ServiceError(404, 'not_found', 'Chamado não encontrado')
    }
    return ticket
  },
}
const attachments: AttachmentRepository = {
  create: async (data) => ({ id: 'att1', createdAt: new Date(), ...data }),
  findById: async () => null,
}

const customer: CurrentUser = { id: 'c1', role: 'customer' }

describe('AttachmentService', () => {
  const service = new AttachmentService(attachments, tickets)

  it('exige arquivo', async () => {
    await expect(service.upload(customer, 't1')).rejects.toMatchObject({ status: 422 })
  })

  it('recusa arquivo maior que 5 MB', async () => {
    const file = {
      size: 5 * 1024 * 1024 + 1,
      mimetype: 'text/plain',
      originalname: 'a.txt',
      buffer: Buffer.from(''),
    }
    await expect(service.upload(customer, 't1', file)).rejects.toMatchObject({ status: 413, code: 'file_too_large' })
  })

  it('recusa tipo não suportado', async () => {
    const file = { size: 10, mimetype: 'image/gif', originalname: 'a.gif', buffer: Buffer.from('') }
    await expect(service.upload(customer, 't1', file)).rejects.toMatchObject({ status: 415, code: 'unsupported_type' })
  })

  it('não deixa outro cliente enviar', async () => {
    await expect(service.upload({ id: 'c2', role: 'customer' }, 't1')).rejects.toMatchObject({ status: 404 })
  })
})
