import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Server } from 'socket.io';

@WebSocketGateway({
  cors: { origin: true },
  namespace: '/care',
})
export class TriageGateway implements OnGatewayInit {
  @WebSocketServer()
  server!: Server;

  afterInit() {
    // Care console realtime namespace ready
  }

  emitQueueUpdate(payload: unknown) {
    this.server?.emit('queue:update', payload);
  }
}
