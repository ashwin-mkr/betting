import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { interval, Subscription } from 'rxjs';
import { Auctions, BetPayload, Bet } from '../auctions';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import Chart from 'chart.js/auto';

@Component({
  selector: 'app-live-auction',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, MatSnackBarModule],
  templateUrl: './live-auction.html',
  styleUrls: ['./live-auction.scss'],
})
export class LiveAuction implements OnInit, OnDestroy {
  sessionId: string | null = null;
  type: 'increasing' | 'decreasing' | null = null;
  ticketId: string | null = null;

  debugMode = false;
  countdown = 0;
  isCountdownEnded = false;
  private countdownSub?: Subscription;
  betAmount: number | null = null;
  allBets: Bet[] = [];

  highestBets: Bet[] = [];
  lowestBets: Bet[] = [];
  isMultipleCandidates = false;

  spinning = false;
  showSpinWheel = false;
  wheelSegments = 6;
  spinRotation = 0;
  currentRotation = 0;
  animationStartTime?: number;
  requestId?: number;
  winner: string | null = null;
  private selectedSegment?: number;

  private betsPollSub?: Subscription;
  errorMessage: string | null = null;

  private barChart?: Chart;
  private lineChart?: Chart;

  constructor(
    private route: ActivatedRoute,
    private auctionService: Auctions,
    private cd: ChangeDetectorRef,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit(): void {
    this.sessionId = this.route.snapshot.paramMap.get('sessionId');
    this.type = this.route.snapshot.paramMap.get('type') as
      | 'increasing'
      | 'decreasing';
    this.ticketId = this.route.snapshot.queryParamMap.get('ticketId');

    if (!this.sessionId || !this.type || !this.ticketId) {
      this.errorMessage =
        'Missing required parameters: sessionId, type, or ticketId';
      return;
    }

    this.fetchCountdown();
    this.startBetsPolling();
  }

  toggleSpinWheel(): void {
    this.showSpinWheel = !this.showSpinWheel;
    if (!this.showSpinWheel) {
      this.spinning = false;
      if (this.requestId) cancelAnimationFrame(this.requestId);
    } else {
      setTimeout(() => {
        const candidates =
          this.type === 'increasing' ? this.highestBets : this.lowestBets;
        if (
          this.winner &&
          this.selectedSegment !== undefined &&
          candidates.length > 0
        ) {
          const spins = 5;
          const degreePerSegment = 360 / this.wheelSegments;
          const targetExtra =
            (this.wheelSegments - this.selectedSegment - 0.5) *
            degreePerSegment;
          this.spinRotation = spins * 360 + targetExtra;
          this.currentRotation = 0;
          this.animationStartTime = performance.now();
          this.spinning = true;
          this.animateSpin(candidates, this.selectedSegment);
        } else {
          this.drawWheel([], 0); // Empty candidates for placeholder
        }
      }, 100); // Delay to ensure canvas is rendered
    }
  }

  fetchCountdown(): void {
    this.auctionService.getRemainingTime(this.sessionId!).subscribe({
      next: (res) => {
        this.countdown =
          res.remainingSeconds ?? res.secondsLeft ?? res.duration ?? 0;
        if (this.countdown > 0) {
          this.startCountdownTimer();
        } else {
          this.isCountdownEnded = true;
          this.startSpinning();
        }
      },
      error: () => {
        this.errorMessage = 'Failed to fetch countdown';
      },
    });
  }

  isTopBet(ticketId: string): boolean {
    if (this.type === 'increasing') {
      return this.highestBets.some(b => b.ticketId === ticketId);
    } else {
      return this.lowestBets.some(b => b.ticketId === ticketId);
    }
  }

  startCountdownTimer(): void {
    this.countdownSub?.unsubscribe();
    this.countdownSub = interval(1000).subscribe(() => {
      if (this.countdown > 0) {
        this.countdown--;
        this.cd.detectChanges();
      } else {
        this.countdownSub?.unsubscribe();
        this.betsPollSub?.unsubscribe();
        this.isCountdownEnded = true;
        this.startSpinning();
      }
    });
  }

  placeBet(): void {
    const ticketIdNum = Number(this.ticketId);
    const betAmountNum = Number(this.betAmount);

    console.log('Placing bet:', {
      ticketId: ticketIdNum,
      latestAmount: betAmountNum,
      countdown: this.countdown
    });

    // Prevent placing bet after countdown expires (unless in debug mode)
    if (this.countdown <= 0 && !this.debugMode) {
      this.snackBar.open('Betting time is over', 'Close', { duration: 3000 });
      return;
    }

    if (isNaN(betAmountNum) || betAmountNum <= 0) {
      this.snackBar.open('Bet amount must be greater than 0', 'Close', { duration: 3000 });
      return;
    }

    if (isNaN(ticketIdNum) || ticketIdNum <= 0) {
      this.snackBar.open('Invalid ticket ID', 'Close', { duration: 3000 });
      return;
    }

    const payload = {
      ticketId: ticketIdNum,
      latestAmount: betAmountNum,
    };

    this.auctionService.placeBet(this.sessionId!, payload, this.type!).subscribe({
      next: () => {
        this.snackBar.open('Bet placed successfully!', 'Close', { duration: 3000 });
        this.loadAuctionDetails();
      },
      error: (error) => {
        console.error('Error placing bet:', error);
        this.snackBar.open(
          error?.error || 'Error placing bet. Please try again.',
          'Close',
          { duration: 3000 }
        );
      }
    });
  }
 loadAuctionDetails(): void {
    console.log('Loading auction details for', this.sessionId);
  }
  startSpinning(): void {
    if (this.allBets.length === 0) {
      this.errorMessage = 'No bets to select winner from';
      return;
    }

    const candidates =
      this.type === 'increasing' ? this.highestBets : this.lowestBets;
    if (candidates.length === 0) return;

    this.wheelSegments = candidates.length;
    this.selectedSegment = Math.floor(Math.random() * candidates.length);
    this.winner = candidates[this.selectedSegment]?.ticketId ?? null;
    this.isMultipleCandidates = candidates.length > 1;
    this.cd.detectChanges();
  }

  animateSpin(candidates: Bet[], selectedSegment: number): void {
    const time = performance.now() - this.animationStartTime!;
    const duration = 4000; // 4 seconds animation

    if (time >= duration) {
      this.currentRotation = this.spinRotation % 360;
      this.drawWheel(candidates, this.currentRotation);
      this.spinning = false;
      if (this.requestId) cancelAnimationFrame(this.requestId);
      this.cd.detectChanges();
      return;
    }

    // Cubic ease-out for smooth deceleration
    const progress = time / duration;
    const eased = 1 - Math.pow(1 - progress, 3);
    this.currentRotation = (eased * this.spinRotation) % 360;

    this.drawWheel(candidates, this.currentRotation);

    this.requestId = requestAnimationFrame(() =>
      this.animateSpin(candidates, selectedSegment)
    );
  }

  drawWheel(candidates: Bet[], rotation: number): void {
    const canvas = document.getElementById(
      'spinWheelCanvas'
    ) as HTMLCanvasElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(centerX, centerY) - 5;

    ctx.clearRect(0, 0, width, height);

    if (candidates.length === 0) {
      // Placeholder if no candidates (e.g., manual toggle)
      ctx.fillStyle = '#ffcc00';
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
      ctx.fill();
      ctx.font = '12px Arial';
      ctx.fillStyle = '#000';
      ctx.textAlign = 'center';
      ctx.fillText('Spin Wheel', centerX, centerY);
      return;
    }

    const arc = (2 * Math.PI) / candidates.length;
    const colors = [
      '#FF6384',
      '#36A2EB',
      '#FFCE56',
      '#4BC0C0',
      '#9966FF',
      '#FF9F40',
    ];

    for (let i = 0; i < candidates.length; i++) {
      const startAngle = i * arc - Math.PI / 2 + (rotation * Math.PI) / 180; // Start from top
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, startAngle, startAngle + arc);
      ctx.lineTo(centerX, centerY);
      ctx.fillStyle = colors[i % colors.length];
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Label
      const textAngle = startAngle + arc / 2;
      const textX = centerX + (radius / 1.5) * Math.cos(textAngle);
      const textY = centerY + (radius / 1.5) * Math.sin(textAngle);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(candidates[i].ticketId, textX, textY);
    }

    // Arrow indicator at the top
    ctx.beginPath();
    ctx.moveTo(centerX - 5, centerY - radius - 10);
    ctx.lineTo(centerX + 5, centerY - radius - 10);
    ctx.lineTo(centerX, centerY - radius);
    ctx.fillStyle = '#dc3545';
    ctx.fill();
  }

fetchBets(): void {
    this.auctionService.getAllBets(this.sessionId!, this.type!).subscribe({
      next: (bets: Bet[]) => {
        this.allBets = bets.map(bet => ({
          ...bet,
          amounts_history: bet.amountsHistory || '' // Ensure it's defined
        }));
        if (bets.length > 0) {
          if (this.type === 'increasing') {
            const maxAmount = Math.max(...bets.map((b) => b.latestAmount));
            const uniqueTickets = [
              ...new Set(
                bets
                  .filter((b) => b.latestAmount === maxAmount)
                  .map((b) => b.ticketId)
              ),
            ];
            this.highestBets = uniqueTickets.map((ticketId) => {
              const matchingBet = bets.find((b) => b.ticketId === ticketId);
              return {
                ticketId,
                latestAmount: maxAmount,
                amounts_history: matchingBet?.amountsHistory || ''
              };
            });
          } else {
            const minAmount = Math.min(...bets.map((b) => b.latestAmount));
            const uniqueTickets = [
              ...new Set(
                bets
                  .filter((b) => b.latestAmount === minAmount)
                  .map((b) => b.ticketId)
              ),
            ];
            this.lowestBets = uniqueTickets.map((ticketId) => {
              const matchingBet = bets.find((b) => b.ticketId === ticketId);
              return {
                ticketId,
                latestAmount: minAmount,
                amounts_history: matchingBet?.amountsHistory || ''
              };
            });
          }
          if (this.isCountdownEnded) {
            this.isMultipleCandidates =
              (this.type === 'increasing'
                ? this.highestBets.length
                : this.lowestBets.length) > 1;
          }
        }
        this.updateCharts();
        this.cd.detectChanges();
      },
      error: () => {
        this.errorMessage = 'Failed to fetch bets';
      },
    });
  }

updateCharts(): void {
    const labels = this.allBets.map((b) => b.ticketId);
    const data = this.allBets.map((b) => b.latestAmount);

    let yMin = 5000;
    let yMax = 40000;
    let yStepSize = 5000;
    if (this.type === 'decreasing') {
      yMin = 60000;
      yMax = 100000;
      yStepSize = 5000;
    }

    // Destroy old charts before creating new
    this.barChart?.destroy();
    this.lineChart?.destroy();

    this.barChart = new Chart('barChart', {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Bet Amount',
            data,
            backgroundColor: 'rgba(40, 167, 69, 0.7)',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            min: yMin,
            max: yMax,
            ticks: {
              stepSize: yStepSize
            }
          },
        },
      },
    });

    this.lineChart = new Chart('lineChart', {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Bet Trend',
            data,
            borderColor: '#007bff',
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            min: yMin,
            max: yMax,
            ticks: {
              stepSize: yStepSize
            }
          },
        },
      },
    });
  }
  startBetsPolling(intervalMs = 2000): void {
    this.betsPollSub?.unsubscribe();
    this.betsPollSub = interval(intervalMs).subscribe(() => this.fetchBets());
  }

  ngOnDestroy(): void {
    this.countdownSub?.unsubscribe();
    this.betsPollSub?.unsubscribe();
    if (this.requestId) cancelAnimationFrame(this.requestId);
    this.barChart?.destroy();
    this.lineChart?.destroy();
  }

}