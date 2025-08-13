import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Auctions {
  sessionId: string;
  sessionName: string;
  type: 'increasing' | 'decreasing';
  duration: number;
  createdAt: string;
  highestBet?: number;
  lowestBet?: number;
  ticketIds?: string[];
  status?: string; // ✅ Add this line if status is optional

}
export interface AuctionSession  {
  type: 'increasing' | 'decreasing';
  status?: string;
}

export interface Bet {
  ticketId: string;
  latestAmount: number;
  amountsHistory?: string;
  
}

export interface BetInfo {
  ticketId: string;
  latestAmount: number;
}

export interface BetPayload {
  ticketId: string;
  amount: number;
  // timestamp: string;
}

@Injectable({
  providedIn: 'root',
})
export class Auctions {
 private increaseBaseUrl = 'http://192.168.0.133:8081/api/bets';
  private decreaseBaseUrl = 'http://192.168.0.133:8081/api/decrease-bets';

  constructor(private http: HttpClient) {}

  /** 🔵 Start a new session based on type */
  createSession(payload: {
    sessionId: string;
    type: 'increasing' | 'decreasing';
  }): Observable<{ sessionId: string }> {
    const url =
      payload.type === 'decreasing'
        ? `${this.decreaseBaseUrl}/session/activate/${payload.sessionId}`
        : `${this.increaseBaseUrl}/session/activate/${payload.sessionId}`;

    return this.http.post<{ sessionId: string }>(url, {}); // backend does not expect a body
  }

  /** 🟢 Place a bet */
placeBet(sessionId: string, payload: { ticketId: number; latestAmount: number; }, type: 'increasing' | 'decreasing'): Observable<string> {
  const baseUrl = type === 'decreasing' ? this.decreaseBaseUrl : this.increaseBaseUrl;
  return this.http.post<string>(`${baseUrl}/place/${sessionId}`, payload, { responseType: 'text' as 'json' });
}


getAllBets(sessionId: string, type: 'increasing' | 'decreasing'):Observable<Bet[]> {
  const baseUrl = type === 'decreasing' ? this.decreaseBaseUrl : this.increaseBaseUrl;
  return this.http.get<Bet[]>(`${baseUrl}/all/${sessionId}`);
}


  /** 🔴 Stop a session */
  stopSession(sessionId: string, type: 'increasing' | 'decreasing'): Observable<any> {
    const baseUrl = type === 'decreasing' ? this.decreaseBaseUrl : this.increaseBaseUrl;
    return this.http.post(`${baseUrl}/session/stop/${sessionId}`, {});
  }

  /** 🏆 Get winner */
  getWinner(sessionId: string, type: 'increasing' | 'decreasing'): Observable<{ ticketId: string }> {
    const baseUrl = type === 'decreasing' ? this.decreaseBaseUrl : this.increaseBaseUrl;
    return this.http.get<{ ticketId: string }>(`${baseUrl}/winner/${sessionId}`);
  }

  /** 🔍 Get session status by ID */
  getSession(sessionId: string, type: 'increasing' | 'decreasing'): Observable<Auctions> {
    const baseUrl = type === 'decreasing' ? this.decreaseBaseUrl : this.increaseBaseUrl;
    return this.http.get<Auctions>(`${baseUrl}/session/status/${sessionId}`);
  }

  /** 🔺 Get highest bet (only for increasing) */
  getHighestBet(sessionId: string): Observable<BetInfo> {
    return this.http.get<BetInfo>(
      `${this.increaseBaseUrl}/highest/${sessionId}`
    );
  }

  /** 🔻 Get lowest bet (only for decreasing) */
  getLowestBet(sessionId: string): Observable<BetInfo> {
    return this.http.get<BetInfo>(
      `${this.decreaseBaseUrl}/lowest/${sessionId}`
    );
  }

getRemainingTime(sessionId: string) {
  const url = `http://192.168.0.133:8081/api/session-time/remaining/${sessionId}`;
  return this.http.get<{ remainingSeconds?: number; secondsLeft?: number; duration?: number }>(url);
}



  // /** ⏳ Get remaining time for session (if backend supports it) */
  // getRemainingTime(sessionId: string, type: 'increasing' | 'decreasing'): Observable<{ remainingSeconds: number }> {
  //   const baseUrl = type === 'decreasing' ? this.decreaseBaseUrl : this.increaseBaseUrl;
  //   return this.http.get<{ remainingSeconds: number }>(`http://192.168.0.133:8081/api/session-time/remaining/${sessionId}`);
  // }

  /** 📋 Get all active sessions */
  getAllSessions(type: 'increasing' | 'decreasing'): Observable<Auctions[]> {
    const baseUrl = type === 'decreasing' ? this.decreaseBaseUrl : this.increaseBaseUrl;
    // console.log(`Fetching ${type} sessions from ${baseUrl}`);
    return this.http.get<Auctions[]>(`${baseUrl}/sessions/active`);
  }
}